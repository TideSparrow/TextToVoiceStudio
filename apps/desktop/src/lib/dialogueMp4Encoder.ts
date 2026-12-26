import { ArrayBufferTarget, Muxer } from "mp4-muxer";

export interface BuiltInMp4Frame {
  canvas: HTMLCanvasElement;
  durationSecs: number;
}

export function isBuiltInMp4Supported(): boolean {
  return (
    typeof VideoEncoder !== "undefined" &&
    typeof VideoFrame !== "undefined" &&
    typeof AudioEncoder !== "undefined" &&
    typeof AudioData !== "undefined"
  );
}

function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const clean = b64.includes(",") ? b64.split(",")[1] : b64;
  const bin = atob(clean.trim());
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes.buffer;
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * Encodes rendered 9:16 chat Canvas frames + MP3 audio into a standard H.264 + AAC `.mp4`
 * 100% in-app using WebCodecs + `mp4-muxer` (zero external FFmpeg required).
 */
export async function encodeDialogueMp4BuiltIn(params: {
  frames: BuiltInMp4Frame[];
  audioBase64: string;
}): Promise<string> {
  if (!isBuiltInMp4Supported()) {
    throw new Error("WebCodecs VideoEncoder/AudioEncoder is not available in this WebView.");
  }
  const { frames, audioBase64 } = params;
  if (frames.length === 0) {
    throw new Error("No frames to encode.");
  }

  const width = frames[0].canvas.width;
  const height = frames[0].canvas.height;

  // 1. Decode MP3 into PCM AudioBuffer
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  const audioCtx = new AudioCtx();
  let audioBuffer: AudioBuffer;
  try {
    const mp3Buf = base64ToArrayBuffer(audioBase64);
    audioBuffer = await audioCtx.decodeAudioData(mp3Buf.slice(0));
  } finally {
    await audioCtx.close().catch(() => {});
  }

  const sampleRate = audioBuffer.sampleRate;
  const numberOfChannels = Math.min(2, Math.max(1, audioBuffer.numberOfChannels));

  // 2. Setup MP4 Muxer (fastStart in-memory for instant playback everywhere)
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: "avc",
      width,
      height,
    },
    audio: {
      codec: "aac",
      numberOfChannels,
      sampleRate,
    },
    fastStart: "in-memory",
    firstTimestampBehavior: "offset",
  });

  // 3. Configure VideoEncoder (H.264 Baseline/Main)
  let videoError: Error | null = null;
  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => {
      muxer.addVideoChunk(chunk, meta);
    },
    error: (err) => {
      videoError = err instanceof Error ? err : new Error(String(err));
    },
  });

  const videoCodecCandidates = ["avc1.420028", "avc1.4d0028", "avc1.42001f"];
  let chosenVideoCodec = videoCodecCandidates[0];
  for (const codec of videoCodecCandidates) {
    try {
      const support = await VideoEncoder.isConfigSupported({
        codec,
        width,
        height,
        bitrate: 2_200_000,
        framerate: 30,
      });
      if (support.supported) {
        chosenVideoCodec = codec;
        break;
      }
    } catch {
      // try next codec
    }
  }

  videoEncoder.configure({
    codec: chosenVideoCodec,
    width,
    height,
    bitrate: 2_200_000,
    framerate: 30,
  });

  // 4. Configure AudioEncoder (AAC-LC)
  let audioError: Error | null = null;
  const audioEncoder = new AudioEncoder({
    output: (chunk, meta) => {
      muxer.addAudioChunk(chunk, meta);
    },
    error: (err) => {
      audioError = err instanceof Error ? err : new Error(String(err));
    },
  });

  audioEncoder.configure({
    codec: "mp4a.40.2",
    numberOfChannels,
    sampleRate,
    bitrate: 128_000,
  });

  // 5. Encode video frames (emit a frame every 0.25s during each bubble hold for smooth seeking & playback)
  let cursorUs = 0;
  const stepSecs = 0.25;
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    const totalDur = Math.max(0.2, f.durationSecs);
    let elapsed = 0;
    while (elapsed < totalDur - 0.001) {
      const slice = Math.min(stepSecs, totalDur - elapsed);
      const durUs = Math.max(33_333, Math.round(slice * 1_000_000));
      const vf = new VideoFrame(f.canvas, {
        timestamp: cursorUs,
        duration: durUs,
      });
      const isKey = elapsed === 0;
      videoEncoder.encode(vf, { keyFrame: isKey });
      vf.close();
      cursorUs += durUs;
      elapsed += slice;
      if (videoError) throw videoError;
    }
  }

  // 6. Encode PCM AudioBuffer in planar Float32 chunks
  const chunkFrames = 4096;
  const totalAudioFrames = audioBuffer.length;
  for (let offset = 0; offset < totalAudioFrames; offset += chunkFrames) {
    const frameCount = Math.min(chunkFrames, totalAudioFrames - offset);
    const planar = new Float32Array(frameCount * numberOfChannels);
    for (let ch = 0; ch < numberOfChannels; ch++) {
      const channelData = audioBuffer.getChannelData(ch);
      planar.set(
        channelData.subarray(offset, offset + frameCount),
        ch * frameCount,
      );
    }
    const timestampUs = Math.round((offset / sampleRate) * 1_000_000);
    const audioData = new AudioData({
      format: "f32-planar",
      sampleRate,
      numberOfFrames: frameCount,
      numberOfChannels,
      timestamp: timestampUs,
      data: planar,
    });
    audioEncoder.encode(audioData);
    audioData.close();
    if (audioError) throw audioError;
  }

  await Promise.all([videoEncoder.flush(), audioEncoder.flush()]);
  videoEncoder.close();
  audioEncoder.close();

  if (videoError) throw videoError;
  if (audioError) throw audioError;

  muxer.finalize();
  return uint8ArrayToBase64(new Uint8Array(target.buffer));
}

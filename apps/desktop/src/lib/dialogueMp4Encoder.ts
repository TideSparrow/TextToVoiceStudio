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
 * Builds a standard 2-byte ISO 14496-3 AudioSpecificConfig for AAC-LC (objectType = 2)
 * so QuickTime, macOS Preview, iOS, and browsers always decode the MP4 audio track cleanly.
 */
function buildAacAudioSpecificConfig(
  sampleRate: number,
  channels: number,
): Uint8Array {
  const freqTable = [
    96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025,
    8000, 7350,
  ];
  let freqIdx = freqTable.indexOf(sampleRate);
  if (freqIdx < 0) freqIdx = 3; // fallback 48000 Hz
  const audioObjectType = 2; // AAC-LC
  const byte0 = (audioObjectType << 3) | (freqIdx >> 1);
  const byte1 = ((freqIdx & 1) << 7) | ((channels & 0x0f) << 3);
  return new Uint8Array([byte0, byte1]);
}

/**
 * Decodes MP3 bytes and resamples to 48kHz stereo PCM via OfflineAudioContext
 * for maximum hardware AAC encoder & QuickTime/iOS compatibility.
 */
async function decodeTo48kStereo(audioBase64: string): Promise<AudioBuffer> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  const tempCtx = new AudioCtx();
  let decoded: AudioBuffer;
  try {
    const mp3Buf = base64ToArrayBuffer(audioBase64);
    decoded = await tempCtx.decodeAudioData(mp3Buf.slice(0));
  } finally {
    await tempCtx.close().catch(() => {});
  }

  const targetSampleRate = 48000;
  const targetChannels = 2;
  const targetLength = Math.max(
    1,
    Math.ceil(decoded.duration * targetSampleRate),
  );
  const offline = new OfflineAudioContext(
    targetChannels,
    targetLength,
    targetSampleRate,
  );
  const src = offline.createBufferSource();
  src.buffer = decoded;
  src.connect(offline.destination);
  src.start(0);
  return offline.startRendering();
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
    throw new Error(
      "WebCodecs VideoEncoder/AudioEncoder is not available in this WebView.",
    );
  }
  const { frames, audioBase64 } = params;
  if (frames.length === 0) {
    throw new Error("No frames to encode.");
  }

  const width = frames[0].canvas.width;
  const height = frames[0].canvas.height;

  // 1. Decode MP3 & normalize to 48kHz stereo PCM
  const audioBuffer = await decodeTo48kStereo(audioBase64);
  const sampleRate = audioBuffer.sampleRate;
  const numberOfChannels = audioBuffer.numberOfChannels;
  const aacDesc = buildAacAudioSpecificConfig(sampleRate, numberOfChannels);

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

  // 4. Configure AudioEncoder (AAC-LC raw frames)
  let audioError: Error | null = null;
  let audioChunkCount = 0;
  let audioMetaSent = false;

  const audioEncoder = new AudioEncoder({
    output: (chunk, _meta) => {
      audioChunkCount += 1;
      // Copy raw chunk bytes so we can strip any unexpected 7-byte ADTS header (macOS WKWebView quirk)
      const raw = new Uint8Array(chunk.byteLength);
      chunk.copyTo(raw);

      let payload = raw;
      if (
        raw.length > 7 &&
        raw[0] === 0xff &&
        (raw[1] & 0xf0) === 0xf0
      ) {
        const hasCrc = (raw[1] & 0x01) === 0;
        const headerLen = hasCrc ? 9 : 7;
        if (raw.length > headerLen) {
          payload = raw.subarray(headerLen);
        }
      }

      // Always inject our clean 2-byte ISO 14496-3 AudioSpecificConfig (`0x11 0x90` for 48kHz stereo AAC-LC).
      // macOS WKWebView's AudioEncoder often returns a wrapped CoreAudio esds cookie whose leading bytes
      // start with 0x00, causing mp4-muxer to write "Audio object type 0 / 0 channels" (silent audio).
      let fixedMeta: EncodedAudioChunkMetadata | undefined;
      if (!audioMetaSent) {
        audioMetaSent = true;
        fixedMeta = {
          decoderConfig: {
            codec: "mp4a.40.2",
            numberOfChannels,
            sampleRate,
            description: aacDesc,
          },
        };
      }

      muxer.addAudioChunkRaw(
        payload,
        chunk.type,
        chunk.timestamp,
        chunk.duration ?? Math.round((1024 / sampleRate) * 1_000_000),
        fixedMeta,
      );
    },
    error: (err) => {
      audioError = err instanceof Error ? err : new Error(String(err));
    },
  });

  const audioCfg = {
    codec: "mp4a.40.2",
    numberOfChannels,
    sampleRate,
    bitrate: 128_000,
    aac: { format: "aac" as const },
  };
  const audioSupport = await AudioEncoder.isConfigSupported(audioCfg).catch(
    () => ({ supported: false }),
  );
  if (!audioSupport.supported) {
    throw new Error("Built-in AAC AudioEncoder is not supported on this system.");
  }
  audioEncoder.configure(audioCfg);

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

  // 6. Encode PCM AudioBuffer in planar Float32 chunks (1024-frame multiples for clean AAC framing)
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
  if (audioChunkCount === 0) {
    throw new Error("Built-in AudioEncoder produced 0 audio chunks.");
  }

  muxer.finalize();
  return uint8ArrayToBase64(new Uint8Array(target.buffer));
}

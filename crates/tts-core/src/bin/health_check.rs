use tts_core::edge::{EdgeTtsClient, SynthesizeRequest};

#[tokio::main]
async fn main() {
    let client = EdgeTtsClient::new();

    println!("[health-check] Fetching Edge Neural TTS voices...");
    let voices = match client.list_voices().await {
        Ok(v) if !v.is_empty() => v,
        Ok(_) => {
            eprintln!("[health-check] ERROR: voice list was empty");
            std::process::exit(1);
        }
        Err(err) => {
            eprintln!("[health-check] ERROR fetching voices: {err}");
            std::process::exit(1);
        }
    };
    println!("[health-check] OK: {} voices available", voices.len());

    let req = SynthesizeRequest {
        text: "Edge TTS Studio health check passed. Sentence boundaries are working.".to_string(),
        voice: "en-US-AndrewMultilingualNeural".to_string(),
        rate: "+0%".to_string(),
        pitch: "+0Hz".to_string(),
        volume: "+0%".to_string(),
    };

    println!("[health-check] Synthesizing EN test sentence...");
    match client.synthesize(&req).await {
        Ok(out) => {
            println!(
                "[health-check] OK (EN): {} bytes MP3, {} boundary events, {:.2}s duration",
                out.audio_mp3.len(),
                out.boundaries.len(),
                out.duration_secs
            );
        }
        Err(err) => {
            eprintln!("[health-check] ERROR synthesizing EN audio: {err}");
            std::process::exit(1);
        }
    }

    let zh_req = SynthesizeRequest {
        text: "Edge TTS Studio Audio Demo. 你可以给不同段落指定不同音色。".to_string(),
        voice: "zh-CN-YunxiNeural".to_string(),
        rate: "+0%".to_string(),
        pitch: "+0Hz".to_string(),
        volume: "+0%".to_string(),
    };
    println!("[health-check] Synthesizing ZH test sentence (ShortName)...");
    match client.synthesize(&zh_req).await {
        Ok(out) => {
            println!(
                "[health-check] OK (ZH ShortName): {} bytes MP3, {} boundary events, {:.2}s duration",
                out.audio_mp3.len(),
                out.boundaries.len(),
                out.duration_secs
            );
        }
        Err(err) => {
            eprintln!("[health-check] ERROR synthesizing ZH ShortName: {err}");
        }
    }

    let zh_full_req = SynthesizeRequest {
        text: "Edge TTS Studio Audio Demo. 你可以给不同段落指定不同音色。".to_string(),
        voice: "Microsoft Server Speech Text to Speech Voice (zh-CN, YunxiNeural)".to_string(),
        rate: "+0%".to_string(),
        pitch: "+0Hz".to_string(),
        volume: "+0%".to_string(),
    };
    println!("[health-check] Synthesizing ZH test sentence (FullName)...");
    match client.synthesize(&zh_full_req).await {
        Ok(out) => {
            println!(
                "[health-check] OK (ZH FullName): {} bytes MP3, {} boundary events, {:.2}s duration",
                out.audio_mp3.len(),
                out.boundaries.len(),
                out.duration_secs
            );
        }
        Err(err) => {
            eprintln!("[health-check] ERROR synthesizing ZH FullName: {err}");
            std::process::exit(1);
        }
    }
}

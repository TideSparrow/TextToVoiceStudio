mod protocol;
mod tools;

use tokio::io::{stdin, stdout, BufReader};

use crate::protocol::run_stdio_loop;
use crate::tools::ToolState;

#[tokio::main]
async fn main() {
    let mut args = std::env::args().skip(1);
    if let Some(arg) = args.next() {
        match arg.as_str() {
            "--version" | "-V" => {
                println!("edge-tts-mcp {}", env!("CARGO_PKG_VERSION"));
                return;
            }
            "--help" | "-h" => {
                eprintln!(
                    "edge-tts-mcp {} — Model Context Protocol (MCP) stdio server for Edge TTS Studio\n\n\
                     USAGE:\n  edge-tts-mcp\n\n\
                     Runs a JSON-RPC 2.0 MCP server over stdin/stdout.\n\
                     Configure this binary in your MCP client (Antigravity, Claude Desktop, Cursor, Claude Code, etc.).",
                    env!("CARGO_PKG_VERSION")
                );
                return;
            }
            other => {
                eprintln!("Unknown argument: {other}\nRun `edge-tts-mcp --help` for usage.");
                std::process::exit(2);
            }
        }
    }

    let state = ToolState::new();
    let reader = BufReader::new(stdin());
    let writer = stdout();

    if let Err(err) = run_stdio_loop(reader, writer, &state).await {
        eprintln!("edge-tts-mcp I/O error: {err}");
        std::process::exit(1);
    }
}

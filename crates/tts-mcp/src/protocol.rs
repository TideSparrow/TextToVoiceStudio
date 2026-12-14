use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tokio::io::{AsyncBufRead, AsyncBufReadExt, AsyncWrite, AsyncWriteExt};

use crate::tools::{tool_definitions, ToolState};

pub const DEFAULT_PROTOCOL_VERSION: &str = "2025-03-26";
const SUPPORTED_PROTOCOL_VERSIONS: &[&str] = &["2025-06-18", "2025-03-26", "2024-11-05"];

const SERVER_INSTRUCTIONS: &str = "\
Edge TTS Studio MCP server provides free Microsoft Edge Neural text-to-speech (no API key required). \
Use `list_voices` to discover voices by locale/gender/keyword (e.g. locale='zh-CN' or 'en-US'). \
Use `synthesize_speech` to generate an MP3 file (and optional SRT/VTT/cues.json subtitles) from plain text (automatically chunks long articles on sentence boundaries). \
Use `synthesize_markdown` to batch-synthesize a Markdown document or multi-speaker script using inline directives like `<!-- voice: zh-CN-YunxiNeural -->`, `[voice: en-US-AvaMultilingualNeural]`, `<!-- pause: 600ms -->`, or `[pause: 1.5s]`, with automatic incremental caching. \
Use `parse_markdown_script` to preview how Markdown will be split into speech blocks before synthesizing.";

#[derive(Debug, Deserialize)]
struct JsonRpcRequest {
    #[allow(dead_code)]
    jsonrpc: Option<String>,
    #[serde(default)]
    id: Option<Value>,
    method: String,
    #[serde(default)]
    params: Option<Value>,
}

#[derive(Debug, Serialize)]
struct JsonRpcResponse {
    jsonrpc: &'static str,
    id: Value,
    #[serde(skip_serializing_if = "Option::is_none")]
    result: Option<Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<JsonRpcError>,
}

#[derive(Debug, Serialize)]
struct JsonRpcError {
    code: i64,
    message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    data: Option<Value>,
}

impl JsonRpcResponse {
    fn ok(id: Value, result: Value) -> Self {
        Self {
            jsonrpc: "2.0",
            id,
            result: Some(result),
            error: None,
        }
    }

    fn err(id: Value, code: i64, message: impl Into<String>) -> Self {
        Self {
            jsonrpc: "2.0",
            id,
            result: None,
            error: Some(JsonRpcError {
                code,
                message: message.into(),
                data: None,
            }),
        }
    }
}

/// Runs the newline-delimited JSON-RPC 2.0 MCP server loop over arbitrary async streams.
pub async fn run_stdio_loop<R, W>(
    mut reader: R,
    mut writer: W,
    state: &ToolState,
) -> std::io::Result<()>
where
    R: AsyncBufRead + Unpin,
    W: AsyncWrite + Unpin,
{
    let mut line = String::new();
    loop {
        line.clear();
        let bytes_read = reader.read_line(&mut line).await?;
        if bytes_read == 0 {
            break;
        }
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }

        let response = handle_raw_message(trimmed, state).await;
        if let Some(resp) = response {
            let serialized = serde_json::to_string(&resp)
                .map_err(|e| std::io::Error::new(std::io::ErrorKind::InvalidData, e))?;
            writer.write_all(serialized.as_bytes()).await?;
            writer.write_all(b"\n").await?;
            writer.flush().await?;
        }
    }
    Ok(())
}

async fn handle_raw_message(raw: &str, state: &ToolState) -> Option<JsonRpcResponse> {
    let req: JsonRpcRequest = match serde_json::from_str(raw) {
        Ok(req) => req,
        Err(err) => {
            return Some(JsonRpcResponse::err(
                Value::Null,
                -32700,
                format!("Parse error: {err}"),
            ));
        }
    };

    // Notifications carry no `id` and must not receive a response.
    let id = match req.id {
        Some(id) => id,
        None => return None,
    };

    let response = match req.method.as_str() {
        "initialize" => handle_initialize(id, req.params),
        "ping" => JsonRpcResponse::ok(id, json!({})),
        "tools/list" => JsonRpcResponse::ok(id, json!({ "tools": tool_definitions() })),
        "tools/call" => handle_tool_call(id, req.params, state).await,
        "resources/list" => JsonRpcResponse::ok(id, json!({ "resources": [] })),
        "prompts/list" => JsonRpcResponse::ok(id, json!({ "prompts": [] })),
        other => JsonRpcResponse::err(id, -32601, format!("Method not found: {other}")),
    };

    Some(response)
}

fn handle_initialize(id: Value, params: Option<Value>) -> JsonRpcResponse {
    let requested_version = params
        .as_ref()
        .and_then(|p| p.get("protocolVersion"))
        .and_then(|v| v.as_str());

    let negotiated_version = match requested_version {
        Some(v) if SUPPORTED_PROTOCOL_VERSIONS.contains(&v) => v,
        _ => DEFAULT_PROTOCOL_VERSION,
    };

    JsonRpcResponse::ok(
        id,
        json!({
            "protocolVersion": negotiated_version,
            "capabilities": {
                "tools": {
                    "listChanged": false
                }
            },
            "serverInfo": {
                "name": "edge-tts-studio",
                "version": env!("CARGO_PKG_VERSION")
            },
            "instructions": SERVER_INSTRUCTIONS
        }),
    )
}

async fn handle_tool_call(
    id: Value,
    params: Option<Value>,
    state: &ToolState,
) -> JsonRpcResponse {
    let params = match params {
        Some(Value::Object(map)) => map,
        _ => {
            return JsonRpcResponse::err(id, -32602, "Missing or invalid params object");
        }
    };

    let name = match params.get("name").and_then(|v| v.as_str()) {
        Some(name) if !name.is_empty() => name,
        _ => {
            return JsonRpcResponse::err(id, -32602, "Missing required string field `name`");
        }
    };

    let arguments = params
        .get("arguments")
        .cloned()
        .unwrap_or_else(|| json!({}));

    match state.call_tool(name, arguments).await {
        Ok(result_value) => {
            let text = serde_json::to_string_pretty(&result_value)
                .unwrap_or_else(|_| result_value.to_string());
            JsonRpcResponse::ok(
                id,
                json!({
                    "content": [
                        {
                            "type": "text",
                            "text": text
                        }
                    ],
                    "isError": false
                }),
            )
        }
        Err(crate::tools::ToolError::UnknownTool(tool_name)) => {
            JsonRpcResponse::err(id, -32602, format!("Unknown tool: {tool_name}"))
        }
        Err(err) => JsonRpcResponse::ok(
            id,
            json!({
                "content": [
                    {
                        "type": "text",
                        "text": err.to_string()
                    }
                ],
                "isError": true
            }),
        ),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::io::BufReader;

    async fn run_session(input_lines: &[&str]) -> Vec<Value> {
        let payload = format!("{}\n", input_lines.join("\n"));
        let reader = BufReader::new(payload.as_bytes());
        let mut out: Vec<u8> = Vec::new();
        let state = ToolState::new();
        run_stdio_loop(reader, &mut out, &state)
            .await
            .expect("stdio loop failed");
        let output_str = String::from_utf8(out).expect("utf8 output");
        output_str
            .lines()
            .filter(|l| !l.trim().is_empty())
            .map(|l| serde_json::from_str(l).expect("valid json response"))
            .collect()
    }

    #[tokio::test]
    async fn handles_initialize_notification_ping_and_tools_list() {
        let responses = run_session(&[
            r#"{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"test","version":"1.0"}}}"#,
            r#"{"jsonrpc":"2.0","method":"notifications/initialized"}"#,
            r#"{"jsonrpc":"2.0","id":2,"method":"ping"}"#,
            r#"{"jsonrpc":"2.0","id":3,"method":"tools/list"}"#,
        ])
        .await;

        assert_eq!(responses.len(), 3);
        assert_eq!(responses[0]["id"], 1);
        assert_eq!(responses[0]["result"]["protocolVersion"], "2025-03-26");
        assert_eq!(responses[0]["result"]["serverInfo"]["name"], "edge-tts-studio");

        assert_eq!(responses[1]["id"], 2);
        assert_eq!(responses[1]["result"], json!({}));

        assert_eq!(responses[2]["id"], 3);
        let tools = responses[2]["result"]["tools"].as_array().unwrap();
        let names: Vec<&str> = tools.iter().map(|t| t["name"].as_str().unwrap()).collect();
        assert_eq!(
            names,
            vec![
                "list_voices",
                "synthesize_speech",
                "synthesize_markdown",
                "parse_markdown_script"
            ]
        );
    }

    #[tokio::test]
    async fn handles_parse_markdown_tool_and_error_cases() {
        let responses = run_session(&[
            r##"{"jsonrpc":"2.0","id":10,"method":"tools/call","params":{"name":"parse_markdown_script","arguments":{"markdown":"# Intro\n\n<!-- voice: zh-CN-YunxiNeural -->\n你好世界。"}}}"##,
            r#"{"jsonrpc":"2.0","id":11,"method":"tools/call","params":{"name":"synthesize_speech","arguments":{"text":"   ","output_path":"/tmp/x.mp3"}}}"#,
            r#"{"jsonrpc":"2.0","id":12,"method":"tools/call","params":{"name":"nonexistent_tool","arguments":{}}}"#,
            r#"{"jsonrpc":"2.0","id":13,"method":"unknown/method"}"#,
            r#"not-valid-json"#,
        ])
        .await;

        assert_eq!(responses.len(), 5);

        // 10: valid tool call
        assert_eq!(responses[0]["result"]["isError"], false);
        let text = responses[0]["result"]["content"][0]["text"].as_str().unwrap();
        let parsed: Value = serde_json::from_str(text).unwrap();
        assert_eq!(parsed["blockCount"], 2);
        assert_eq!(parsed["blocks"][1]["voice"], "zh-CN-YunxiNeural");

        // 11: tool execution error -> isError: true
        assert_eq!(responses[1]["result"]["isError"], true);

        // 12: unknown tool -> JSON-RPC -32602
        assert_eq!(responses[2]["error"]["code"], -32602);

        // 13: unknown method -> JSON-RPC -32601
        assert_eq!(responses[3]["error"]["code"], -32601);

        // invalid JSON -> JSON-RPC -32700
        assert_eq!(responses[4]["error"]["code"], -32700);
    }
}

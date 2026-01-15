import { useState, useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import "./App.css";

type Mode = "none" | "server" | "client";

interface DisplayInfo {
  index: number;
  width: number;
  height: number;
}

function App() {
  const [mode, setMode] = useState<Mode>("none");
  const [isActive, setIsActive] = useState(false);
  const [status, setStatus] = useState("");
  const [displays, setDisplays] = useState<DisplayInfo[]>([]);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const unlisten = listen<string>("screen-frame", async (event) => {
      if (!canvasRef.current) return;

      try {
        // Decode base64 to blob
        const base64Data = event.payload;
        const binaryString = atob(base64Data);
        const bytes = new Uint8Array(binaryString.length);
        for (let i = 0; i < binaryString.length; i++) {
          bytes[i] = binaryString.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: "image/jpeg" });

        // Create ImageBitmap for better performance
        const imageBitmap = await createImageBitmap(blob);

        // Draw to canvas
        const canvas = canvasRef.current;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          canvas.width = imageBitmap.width;
          canvas.height = imageBitmap.height;
          ctx.drawImage(imageBitmap, 0, 0);
        }

        // Clean up
        imageBitmap.close();
      } catch (error) {
        console.error("Failed to render frame:", error);
      }
    });

    // Load available displays
    loadDisplays();

    return () => {
      unlisten.then((fn) => fn());
    };
  }, []);

  const loadDisplays = async () => {
    try {
      const result = await invoke<DisplayInfo[]>("get_displays");
      setDisplays(result);
    } catch (error) {
      console.error("Failed to load displays:", error);
    }
  };

  const startServer = async () => {
    try {
      const result = await invoke<string>("start_server");
      setStatus(result);
      setIsActive(true);
    } catch (error) {
      setStatus(`Error: ${error}`);
    }
  };

  const stopServer = async () => {
    try {
      const result = await invoke<string>("stop_server");
      setStatus(result);
      setIsActive(false);
    } catch (error) {
      setStatus(`Error: ${error}`);
    }
  };

  const startClient = async () => {
    try {
      const result = await invoke<string>("start_client");
      setStatus(result);
      setIsActive(true);
    } catch (error) {
      setStatus(`Error: ${error}`);
    }
  };

  const stopClient = async () => {
    try {
      const result = await invoke<string>("stop_client");
      setStatus(result);
      setIsActive(false);
      
      // Clear canvas
      if (canvasRef.current) {
        const ctx = canvasRef.current.getContext("2d");
        if (ctx) {
          ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
        }
      }
    } catch (error) {
      setStatus(`Error: ${error}`);
    }
  };

  return (
    <div className="container">
      <h1>Screen Sharing - UDP Multicast</h1>
      
      {mode === "none" && (
        <div className="mode-selection">
          <h2>Chọn chế độ:</h2>
          <button onClick={() => setMode("server")} className="mode-btn">
            🖥️ Server (Giảng viên)
          </button>
          <button onClick={() => setMode("client")} className="mode-btn">
            👁️ Client (Học viên)
          </button>
        </div>
      )}

      {mode === "server" && (
        <div className="server-mode">
          <h2>🖥️ Server Mode - Chia sẻ màn hình</h2>
          
          {displays.length > 0 && (
            <div className="status">
              <strong>Màn hình khả dụng:</strong>
              {displays.map((d) => (
                <div key={d.index}>
                  Display {d.index + 1}: {d.width}x{d.height}
                </div>
              ))}
            </div>
          )}
          
          <div className="controls">
            {!isActive ? (
              <button onClick={startServer} className="start-btn">
                Bắt đầu chia sẻ
              </button>
            ) : (
              <button onClick={stopServer} className="stop-btn">
                Dừng chia sẻ
              </button>
            )}
            <button onClick={() => { setMode("none"); setIsActive(false); }} className="back-btn">
              Quay lại
            </button>
          </div>
          {isActive && (
            <div className="status-active">
              ✅ Đang chia sẻ màn hình qua UDP Multicast (239.0.0.1:9999)
              <br />
              📡 Sử dụng scrap library cho hiệu suất tối ưu
            </div>
          )}
        </div>
      )}

      {mode === "client" && (
        <div className="client-mode">
          <h2>👁️ Client Mode - Xem màn hình</h2>
          <div className="controls">
            {!isActive ? (
              <button onClick={startClient} className="start-btn">
                Kết nối
              </button>
            ) : (
              <button onClick={stopClient} className="stop-btn">
                Ngắt kết nối
              </button>
            )}
            <button onClick={() => { setMode("none"); setIsActive(false); }} className="back-btn">
              Quay lại
            </button>
          </div>
          {isActive && (
            <div className="screen-display">
              <canvas ref={canvasRef} />
            </div>
          )}
        </div>
      )}

      {status && <p className="status">{status}</p>}
    </div>
  );
}

export default App;

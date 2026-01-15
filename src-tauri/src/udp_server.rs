use std::net::UdpSocket;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tokio::time::sleep;

const MULTICAST_ADDR: &str = "239.0.0.1:9999";
const CHUNK_SIZE: usize = 60000; // UDP safe size

pub struct UdpServer {
    socket: Arc<UdpSocket>,
    is_running: Arc<Mutex<bool>>,
}

impl UdpServer {
    pub fn new() -> Result<Self, String> {
        let socket = UdpSocket::bind("0.0.0.0:0")
            .map_err(|e| format!("Failed to bind socket: {}", e))?;
        
        socket.set_multicast_ttl_v4(32)
            .map_err(|e| format!("Failed to set TTL: {}", e))?;
        
        Ok(Self {
            socket: Arc::new(socket),
            is_running: Arc::new(Mutex::new(false)),
        })
    }
    
    pub async fn start_streaming<F>(&self, capture_fn: F) -> Result<(), String>
    where
        F: Fn() -> Result<Vec<u8>, String> + Send + 'static,
    {
        *self.is_running.lock().unwrap() = true;
        let socket = self.socket.clone();
        let is_running = self.is_running.clone();
        
        tokio::spawn(async move {
            while *is_running.lock().unwrap() {
                match capture_fn() {
                    Ok(data) => {
                        if let Err(e) = Self::send_chunked(&socket, &data).await {
                            eprintln!("Send error: {}", e);
                        }
                    }
                    Err(e) => eprintln!("Capture error: {}", e),
                }
                sleep(Duration::from_millis(100)).await; // ~10 FPS
            }
        });
        
        Ok(())
    }
    
    async fn send_chunked(socket: &UdpSocket, data: &[u8]) -> Result<(), String> {
        let total_chunks = (data.len() + CHUNK_SIZE - 1) / CHUNK_SIZE;
        let frame_id = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_millis() as u32;
        
        for (i, chunk) in data.chunks(CHUNK_SIZE).enumerate() {
            let mut packet = Vec::new();
            packet.extend_from_slice(&frame_id.to_be_bytes());
            packet.extend_from_slice(&(i as u32).to_be_bytes());
            packet.extend_from_slice(&(total_chunks as u32).to_be_bytes());
            packet.extend_from_slice(chunk);
            
            socket.send_to(&packet, MULTICAST_ADDR)
                .map_err(|e| format!("Send failed: {}", e))?;
        }
        
        Ok(())
    }
    
    pub fn stop(&self) {
        *self.is_running.lock().unwrap() = false;
    }
}

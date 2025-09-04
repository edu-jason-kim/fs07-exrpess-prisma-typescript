import { NodeSSH } from "node-ssh";
import { PrismaClient } from "@prisma/client";
import dotenv from "dotenv";
import fs from "fs";
import net from "net";

dotenv.config();

const ssh = new NodeSSH();

export async function createSSHTunnel() {
  try {
    console.log("Establishing SSH tunnel...");
    
    const privateKey = fs.readFileSync(process.env.SSH_PRIVATE_KEY_PATH || "", "utf8");
    
    await ssh.connect({
      host: process.env.SSH_HOST || "",
      port: parseInt(process.env.SSH_PORT || "22"),
      username: process.env.SSH_USERNAME || "",
      privateKey: privateKey,
      tryKeyboard: true,
    });

    const localPort = parseInt(process.env.LOCAL_DB_PORT || "5432");
    const remoteHost = process.env.REMOTE_DB_HOST || "localhost";
    const remotePort = parseInt(process.env.REMOTE_DB_PORT || "5432");

    // Create local server for port forwarding
    const server = net.createServer((sock) => {
      ssh.forwardOut(
        sock.remoteAddress || "",
        sock.remotePort || 0,
        remoteHost,
        remotePort
      ).then((stream) => {
        sock.pipe(stream).pipe(sock);
      }).catch((err) => {
        console.error("Forward error:", err);
        sock.end();
      });
    });

    server.listen(localPort, "127.0.0.1");
    
    console.log(`SSH tunnel established: localhost:${localPort} -> ${remoteHost}:${remotePort}`);
    
    return ssh;
  } catch (error) {
    console.error("Failed to establish SSH tunnel:", error);
    throw error;
  }
}

export async function closeTunnel() {
  if (ssh.isConnected()) {
    ssh.dispose();
    console.log("SSH tunnel closed");
  }
}

export async function connectWithTunnel() {
  const tunnel = await createSSHTunnel();
  const prisma = new PrismaClient();
  
  return { prisma, tunnel };
}
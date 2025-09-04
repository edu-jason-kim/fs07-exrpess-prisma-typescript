import express from "express";
import dotenv from "dotenv";
import { File, PrismaClient } from "@prisma/client";
import { connectWithTunnel, closeTunnel } from "./ssh-tunnel";

dotenv.config();

const app = express();
app.use(express.json());

let prisma: PrismaClient;

const initializeDatabase = async () => {
  if (process.env.USE_SSH_TUNNEL === "true") {
    const connection = await connectWithTunnel();
    prisma = connection.prisma;
  } else {
    prisma = new PrismaClient();
  }
};

initializeDatabase().catch(console.error);

app.post("/api/files", async (req, res) => {
  const { name, path, size } = req.body;

  const newFile: File = await prisma.file.create({
    data: { name, path, size },
  });

  res.status(201).json(newFile);
});

app.get("/api/files", async (req, res) => {
  const files: File[] = await prisma.file.findMany();
  res.status(201).json(files);
});

app.get("/", (req, res) => {
  res.send("hello world");
});

const server = app.listen(3000, () => {
  console.log("server alive: 3000");
});

process.on("SIGTERM", async () => {
  console.log("SIGTERM signal received: closing HTTP server");
  server.close();
  await prisma.$disconnect();
  await closeTunnel();
  process.exit(0);
});

process.on("SIGINT", async () => {
  console.log("SIGINT signal received: closing HTTP server");
  server.close();
  await prisma.$disconnect();
  await closeTunnel();
  process.exit(0);
});

import express from "express";
import dotenv from "dotenv";
import { File, PrismaClient } from "@prisma/client";

dotenv.config();

const app = express();
app.use(express.json());

const prisma = new PrismaClient();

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

app.listen(3000, () => {
  console.log("server alive: 3000");
});

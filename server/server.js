// server/server.js (Backend using ES Modules)

import express from "express";
import http from "http";
import { Server as SocketIo } from "socket.io";
import cors from "cors";
import jwt from "jsonwebtoken";
import { User, Message } from "./database.js"; // make sure this file uses `export`

const app = express();
const server = http.createServer(app);
const io = new SocketIo(server, {
  cors: {
    origin: "http://localhost:5173",
    methods: ["GET", "POST"],
  },
});

const JWT_SECRET = "your-secret-key-change-in-production";
const connectedUsers = new Map();

// Middleware
app.use(
  cors({
    origin: "http://localhost:5173",
    credentials: true,
  })
);
app.use(express.json());

// Auth middleware
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];
  if (!token) return res.sendStatus(401);

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.sendStatus(403);
    req.user = user;
    next();
  });
};

// Routes
app.post("/api/register", async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ error: "Username and password required" });
    }

    if (password.length < 3) {
      return res
        .status(400)
        .json({ error: "Password must be at least 3 characters" });
    }

    const user = await User.create(username, password);
    const token = jwt.sign(
      { id: user.id, username: user.username },
      JWT_SECRET
    );

    res.json({ token, user: { id: user.id, username: user.username } });
  } catch (error) {
    res.status(400).json({ error: error.message || "Registration failed" });
  }
});

app.post("/api/login", async (req, res) => {
  try {
    const { username, password } = req.body;

    const user = await User.findByUsername(username);
    if (!user) return res.status(401).json({ error: "Invalid credentials" });

    const isValid = await User.validatePassword(user, password);
    if (!isValid) return res.status(401).json({ error: "Invalid credentials" });

    const token = jwt.sign(
      { id: user.id, username: user.username },
      JWT_SECRET
    );
    res.json({ token, user: { id: user.id, username: user.username } });
  } catch (error) {
    res.status(500).json({ error: error.message || "Login failed" });
  }
});

app.get("/api/messages", authenticateToken, (_req, res) => {
  try {
    const messages = Message.getAll();
    res.json(messages);
  } catch (error) {
    res.status(500).json({ error: error.message || "Failed to fetch messages" });
  }
});

// Socket.io connection
io.use((socket, next) => {
  const token = socket.handshake.auth.token;
  if (!token) return next(new Error("Authentication error"));

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return next(new Error("Authentication error"));
    socket.user = user;
    next();
  });
});

io.on("connection", (socket) => {
  console.log(`✅ User ${socket.user.username} connected`);

  connectedUsers.set(socket.user.id, {
    id: socket.user.id,
    username: socket.user.username,
    socketId: socket.id,
  });

  io.emit("users_online", Array.from(connectedUsers.values()));

  socket.on("send_message", (data) => {
    try {
      const message = Message.create(
        socket.user.id,
        socket.user.username,
        data.content
      );
      io.emit("new_message", message);
    } catch (error) {
      socket.emit("error", { message: "Failed to send message" });
    }
  });

  socket.on("typing_start", () => {
    socket.broadcast.emit("user_typing", {
      username: socket.user.username,
      typing: true,
    });
  });

  socket.on("typing_stop", () => {
    socket.broadcast.emit("user_typing", {
      username: socket.user.username,
      typing: false,
    });
  });

  socket.on("disconnect", () => {
    console.log(`❌ User ${socket.user.username} disconnected`);
    connectedUsers.delete(socket.user.id);
    io.emit("users_online", Array.from(connectedUsers.values()));
  });
});

// Start server
const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
});

/// <reference lib="deno.ns" />
import { load } from "@std/dotenv";

// Load .env file at startup
await load({ export: true });

import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import Anthropic from "@anthropic-ai/sdk";
import { resolve } from "node:path";
import { env } from "node:process";


// Init worker pool
const workerPool: Worker[] = [];
const WORKER_POOL_SIZE = 4;
for (let i = 0; i < WORKER_POOL_SIZE; i++){
  const worker = new Worker(new URL("./api-worker.ts", import.meta.url).href, {
    type: "module",
    deno: {
      permissions: {
        env: true,
        net: true,
        read: true,
      },
    },
  });
  workerPool.push(worker);
}

let currentWorkerIndex = 0;
let requestIdCounter = 0;

// Helper to get next available worker
function getNextWorker() {
  const worker = workerPool[currentWorkerIndex];
  currentWorkerIndex = (currentWorkerIndex + 1) % workerPool.length;
  return worker;
}






const app = new Hono();

// Enable CORS for your frontend
app.use("*", cors({
  origin: [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
  ],
  credentials: true,
}));

// Add request logging
app.use("*", logger());

// Basic health check endpoint
app.get("/", (c) => c.text("Email Generator Backend is running"));

// Simple rate limiting implementation
const rateLimitMap = new Map<string, { count: number; resetTime: number }>();

function rateLimit(maxRequests: number, windowMs: number) {
  return (c: { req: { header: (name: string) => string | undefined }; json: (data: unknown, status?: number, headers?: Record<string, string>) => Response }, next: () => Promise<Response> | Response) => {
    const ip = c.req.header("x-forwarded-for") || c.req.header("x-real-ip") || "unknown";
    const now = Date.now();

    const userLimit = rateLimitMap.get(ip);

    if (!userLimit || now > userLimit.resetTime) {
      // New window or expired window
      rateLimitMap.set(ip, { count: 1, resetTime: now + windowMs });
      return next();
    }

    if (userLimit.count >= maxRequests) {
      // Rate limit exceeded
      const retryAfter = Math.ceil((userLimit.resetTime - now) / 1000);
      return c.json(
        { error: `Rate limit exceeded. Try again in ${retryAfter} seconds.` },
        429,
        { "Retry-After": retryAfter.toString() }
      );
    }

    // Increment count
    userLimit.count++;
    return next();
  };
}

// Clean up old entries every 10 minutes
setInterval(() => {
  const now = Date.now();
  for (const [ip, data] of rateLimitMap.entries()) {
    if (now > data.resetTime) {
      rateLimitMap.delete(ip);
    }
  }
}, 10 * 60 * 1000);

// Example API endpoint
app.get("/api/hello", (c) => {
  return c.json({ message: "Hello from Email Generator API!" });
});


// Generate email endpoint - Rate limited to 2 requests per minute
app.post("/api/generate-email", rateLimit(2, 60 * 1000), async (c) => {
  try{
    const body = await c.req.json();
    const { originalEmail, personality, additionalContext } = body;

    const worker = getNextWorker();
    const requestId = requestIdCounter++;

    // Create a promise that resolves when worker responds
    const result = await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error("Worker timeout"));
      }, 60000); // 60 second timeout

      const handler = (e: MessageEvent) => {
        if (e.data.id === requestId){
          clearTimeout(timeout);
          worker.removeEventListener("message",handler);

          if (e.data.success) {
            resolve(e.data.result);
          } else {
            reject(new Error(e.data.error));
          }
        }
      };
      worker.addEventListener("message", handler);

      // send request to worker
      worker.postMessage({
        id: requestId,
        originalEmail,
        personality,
        additionalContext,
      });
    });

    return c.json({ result });
  } catch (error) {
    console.error("Error generating email:", error);
    return c.json({ error: "Failed to generate email" }, 500);
  }
});

const PORT = parseInt(Deno.env.get("PORT") || "3001");
console.log(`🚀 Server running on http://localhost:${PORT}`);
Deno.serve({ port: PORT }, app.fetch);

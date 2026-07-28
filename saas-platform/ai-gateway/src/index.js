const express = require("express");

const app = express();
app.use(express.json({ limit: "20mb" }));

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "ai-gateway" });
});

app.post("/v1/test", (req, res) => {
  const { provider, apiKey } = req.body || {};

  if (!provider || !apiKey) {
    res.status(400).json({ ok: false, message: "Missing provider or API key." });
    return;
  }

  // Backend passes the decrypted key only over the private Docker network.
  // Never expose this service directly to the Internet.
  res.json({
    ok: true,
    provider,
    message: "Key received. Real provider checks are enabled in the next implementation step.",
  });
});

app.post("/v1/extract", (req, res) => {
  const { provider, apiKey, task } = req.body || {};
  if (!provider || !apiKey || !task) {
    res.status(400).json({ ok: false, message: "Missing AI request data." });
    return;
  }

  res.json({
    ok: true,
    provider,
    task,
    message: "AI Gateway is ready. Enable OpenAI/Claude/Gemini adapters in the next step.",
  });
});

const port = Number(process.env.PORT || 4100);
app.listen(port, () => {
  console.log(`AI Gateway listening on ${port}`);
});

require("dotenv").config();
const express = require("express");
const mongoose = require("mongoose");
const multer = require("multer");
const cors = require("cors");
const path = require("path");
const cloudinary = require("cloudinary").v2;

const app = express();
const PORT = process.env.PORT || 5000;
const MONGODB_URI =
  process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/my_rhythm_studio";

const isVercel = Boolean(process.env.VERCEL);

const hasCloudinary = Boolean(
  process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET
);

if (hasCloudinary) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET
  });
}

function uploadBufferToCloudinary(fileBuffer, originalName) {
  return new Promise((resolve, reject) => {
    const safeName =
      path
        .basename(originalName || "track", path.extname(originalName || ""))
        .replace(/[^a-z0-9_-]/gi, "_")
        .slice(0, 50) || "track";

    const stream = cloudinary.uploader.upload_stream(
      {
        resource_type: "video",
        folder: "myrhythmsouth/songs",
        public_id: `${Date.now()}-${safeName}`
      },
      (error, result) => {
        if (error) return reject(error);
        resolve(result);
      }
    );

    stream.end(fileBuffer);
  });
}

app.use(cors());
app.use(express.json({ limit: "5mb" }));
app.use(express.static(path.join(__dirname, "public")));

const songSchema = new mongoose.Schema({
  title: { type: String, required: true },
  artist: { type: String, default: "Unknown artist" },
  duration: { type: Number, default: 0 },
  bpm: { type: Number, default: 0 },
  originalName: String,
  filename: { type: String, default: "" },
  audioUrl: { type: String, default: "" },
  audioPublicId: { type: String, default: "" },
  mimeType: String,
  size: Number,
  uploadedAt: { type: Date, default: Date.now },
  analysisStatus: { type: String, default: "pending" }
});

const noteSchema = new mongoose.Schema(
  {
    id: String,
    type: { type: String, enum: ["tap", "hold", "flick"], default: "tap" },
    lane: Number,
    startTime: Number,
    endTime: Number,
    flickDirection: { type: String, default: "up" }
  },
  { _id: false }
);

const beatmapSchema = new mongoose.Schema({
  songId: { type: mongoose.Schema.Types.ObjectId, ref: "Song", required: true },
  difficulty: {
    type: String,
    enum: ["EASY", "NORMAL", "HARD", "EXPERT"],
    required: true
  },
  bpm: Number,
  offset: { type: Number, default: 0 },
  noteSpeed: { type: Number, default: 1 },
  laneCount: { type: Number, default: 5 },
  seed: Number,
  notes: [noteSchema],
  generatedAt: { type: Date, default: Date.now }
});
beatmapSchema.index({ songId: 1, difficulty: 1 }, { unique: true });

const resultSchema = new mongoose.Schema({
  songId: { type: mongoose.Schema.Types.ObjectId, ref: "Song" },
  beatmapId: { type: mongoose.Schema.Types.ObjectId, ref: "Beatmap" },
  songTitle: String,
  difficulty: String,
  score: Number,
  accuracy: Number,
  combo: Number,
  maxCombo: Number,
  perfect: Number,
  great: Number,
  good: Number,
  bad: Number,
  miss: Number,
  rank: String,
  playedAt: { type: Date, default: Date.now }
});

const Song = mongoose.models.Song || mongoose.model("Song", songSchema);
const Beatmap =
  mongoose.models.Beatmap || mongoose.model("Beatmap", beatmapSchema);
const PlayResult =
  mongoose.models.PlayResult || mongoose.model("PlayResult", resultSchema);

const storage = multer.memoryStorage();

const allowed = new Set([".mp3", ".wav", ".ogg", ".m4a", ".flac", ".aac", ".webm"]);
const upload = multer({
  storage,
  limits: {
    fileSize: (Number(process.env.MAX_UPLOAD_MB) || 50) * 1024 * 1024
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.has(ext) || file.mimetype.startsWith("audio/")) {
      cb(null, true);
    } else {
      cb(new Error("Định dạng không được hỗ trợ. Hãy chọn file âm thanh."));
    }
  }
});

let dbConnectPromise = null;
async function ensureDbConnection() {
  if (mongoose.connection.readyState === 1) return;
  if (!MONGODB_URI) {
    throw new Error("Thiếu biến môi trường MONGODB_URI.");
  }
  if (!dbConnectPromise) {
    dbConnectPromise = mongoose
      .connect(MONGODB_URI, {
        dbName: "my_rhythm_studio",
        serverSelectionTimeoutMS: 8000
      })
      .catch((err) => {
        dbConnectPromise = null;
        console.error("Không kết nối được MongoDB:", err.message);
        throw new Error(`Lỗi kết nối MongoDB: ${err.message}`);
      });
  }
  await dbConnectPromise;
}

app.use(async (req, _res, next) => {
  if (req.path === "/api/health") return next();
  try {
    await ensureDbConnection();
    next();
  } catch (err) {
    next(err);
  }
});

app.get("/api/health", async (_req, res) => {
  try {
    await ensureDbConnection();
    res.json({
      ok: true,
      database: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
      cloudinaryConfigured: hasCloudinary
    });
  } catch (err) {
    res.status(500).json({
      ok: false,
      database: "disconnected",
      error: err.message
    });
  }
});

app.post(
  "/api/songs/upload",
  upload.single("audio"),
  async (req, res, next) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: "Bạn chưa chọn file âm thanh." });
      }
      if (!hasCloudinary) {
        return res.status(500).json({
          error:
            "Thiếu cấu hình Cloudinary (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET)."
        });
      }

      const uploaded = await uploadBufferToCloudinary(
        req.file.buffer,
        req.file.originalname
      );

      const title = (
        req.body.title ||
        path.basename(req.file.originalname, path.extname(req.file.originalname))
      ).trim();

      const song = await Song.create({
        title: title || "Untitled track",
        artist: (req.body.artist || "Unknown artist").trim(),
        originalName: req.file.originalname,
        filename: uploaded.public_id || req.file.originalname,
        audioUrl: uploaded.secure_url,
        audioPublicId: uploaded.public_id,
        mimeType: req.file.mimetype,
        size: req.file.size
      });

      res.status(201).json(song);
    } catch (e) {
      next(e);
    }
  }
);

app.get("/api/songs", async (_req, res, next) => {
  try {
    const songs = await Song.find().sort({ uploadedAt: -1 }).lean();
    res.json(songs);
  } catch (e) {
    next(e);
  }
});

app.get("/api/songs/:id", async (req, res, next) => {
  try {
    const song = await Song.findById(req.params.id);
    if (!song) {
      return res.status(404).json({ error: "Không tìm thấy bài hát." });
    }
    res.json(song);
  } catch (e) {
    next(e);
  }
});

app.get("/api/songs/:id/audio", async (req, res, next) => {
  try {
    const song = await Song.findById(req.params.id);
    if (!song) {
      return res.status(404).json({ error: "Không tìm thấy bài hát." });
    }
    if (song.audioUrl) {
      return res.redirect(song.audioUrl);
    }
    return res.status(404).json({
      error:
        "File nhạc cũ không có link lưu trữ lâu dài. Hãy xóa và tải lại bài nhạc này."
    });
  } catch (e) {
    next(e);
  }
});

app.patch("/api/songs/:id/analysis", async (req, res, next) => {
  try {
    const song = await Song.findByIdAndUpdate(
      req.params.id,
      {
        duration: Number(req.body.duration) || 0,
        bpm: Number(req.body.bpm) || 0,
        analysisStatus: "complete"
      },
      { new: true }
    );
    if (!song) {
      return res.status(404).json({ error: "Không tìm thấy bài hát." });
    }
    res.json(song);
  } catch (e) {
    next(e);
  }
});

app.delete("/api/songs/:id", async (req, res, next) => {
  try {
    const song = await Song.findById(req.params.id);
    if (!song) {
      return res.status(404).json({ error: "Không tìm thấy bài hát." });
    }
    if (song.audioPublicId && hasCloudinary) {
      await cloudinary.uploader
        .destroy(song.audioPublicId, { resource_type: "video" })
        .catch(() => null);
    }
    await Beatmap.deleteMany({ songId: song._id });
    await PlayResult.deleteMany({ songId: song._id });
    await song.deleteOne();
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

app.post("/api/beatmaps/generate/:songId", async (req, res, next) => {
  try {
    const song = await Song.findById(req.params.songId);
    if (!song) {
      return res.status(404).json({ error: "Không tìm thấy bài hát." });
    }
    const difficulty = String(req.body.difficulty || "NORMAL").toUpperCase();
    if (!["EASY", "NORMAL", "HARD", "EXPERT"].includes(difficulty)) {
      return res.status(400).json({ error: "Độ khó không hợp lệ." });
    }
    const notes = Array.isArray(req.body.notes) ? req.body.notes : [];
    if (!notes.length) {
      return res.status(400).json({ error: "Chưa có dữ liệu note để lưu." });
    }
    if (notes.length > 20000) {
      return res.status(400).json({ error: "Beatmap vượt quá giới hạn." });
    }
    const safeNotes = notes.map((n, i) => ({
      id: String(n.id || `n${i}`),
      type: ["tap", "hold", "flick"].includes(n.type) ? n.type : "tap",
      lane: Math.max(0, Math.min(4, Number(n.lane) || 0)),
      startTime: Math.max(0, Number(n.startTime) || 0),
      endTime: Math.max(0, Number(n.endTime) || Number(n.startTime) || 0),
      flickDirection:
        n.flickDirection === "left"
          ? "left"
          : n.flickDirection === "right"
          ? "right"
          : "up"
    }));
    const beatmap = await Beatmap.findOneAndUpdate(
      { songId: song._id, difficulty },
      {
        songId: song._id,
        difficulty,
        bpm: Number(req.body.bpm) || song.bpm || 120,
        offset: Number(req.body.offset) || 0,
        noteSpeed: Number(req.body.noteSpeed) || 1,
        laneCount: 5,
        seed: Number(req.body.seed) || 1,
        notes: safeNotes,
        generatedAt: new Date()
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    res.json(beatmap);
  } catch (e) {
    next(e);
  }
});

app.get("/api/beatmaps/:songId/:difficulty", async (req, res, next) => {
  try {
    const beatmap = await Beatmap.findOne({
      songId: req.params.songId,
      difficulty: String(req.params.difficulty).toUpperCase()
    });
    if (!beatmap) {
      return res
        .status(404)
        .json({ error: "Chưa có beatmap cho độ khó này." });
    }
    res.json(beatmap);
  } catch (e) {
    next(e);
  }
});

app.post("/api/results", async (req, res, next) => {
  try {
    const data = req.body || {};
    const result = await PlayResult.create({
      songId: data.songId || undefined,
      beatmapId: data.beatmapId || undefined,
      songTitle: String(data.songTitle || "Unknown track"),
      difficulty: String(data.difficulty || "NORMAL"),
      score: Number(data.score) || 0,
      accuracy: Number(data.accuracy) || 0,
      combo: Number(data.combo) || 0,
      maxCombo: Number(data.maxCombo) || 0,
      perfect: Number(data.perfect) || 0,
      great: Number(data.great) || 0,
      good: Number(data.good) || 0,
      bad: Number(data.bad) || 0,
      miss: Number(data.miss) || 0,
      rank: String(data.rank || "C")
    });
    res.status(201).json(result);
  } catch (e) {
    next(e);
  }
});

app.get("/api/results", async (_req, res, next) => {
  try {
    res.json(
      await PlayResult.find().sort({ playedAt: -1 }).limit(100).lean()
    );
  } catch (e) {
    next(e);
  }
});

app.get("/api/results/statistics", async (_req, res, next) => {
  try {
    const [songCount, resultCount, top] = await Promise.all([
      Song.countDocuments(),
      PlayResult.countDocuments(),
      PlayResult.findOne().sort({ score: -1 }).lean()
    ]);
    res.json({
      songCount,
      resultCount,
      bestScore: top ? top.score : 0,
      bestRank: top ? top.rank : "-"
    });
  } catch (e) {
    next(e);
  }
});

app.use((err, _req, res, _next) => {
  console.error(err);
  const status = err instanceof multer.MulterError ? 400 : 500;
  res.status(status).json({ error: err.message || "Lỗi máy chủ." });
});

module.exports = app;

if (!isVercel) {
  ensureDbConnection().then(() => {
    app.listen(PORT, () =>
      console.log(`MY RHYTHM STUDIO: http://localhost:${PORT}`)
    );
  });
}

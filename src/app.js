const fs = require("fs");
const path = require("path");
const express = require("express");
const cors = require("cors");
const multer = require("multer");
const { ApolloServer } = require("@apollo/server");
const { expressMiddleware } = require("@as-integrations/express5");
const { typeDefs, resolvers } = require("./graphql/schema");

const uploadDir = path.join(__dirname, "../../frontend/public/images/uploads");
const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;

fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_, __, callback) => callback(null, uploadDir),
  filename: (_, file, callback) => {
    const extension = path.extname(file.originalname) || ".jpg";
    callback(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${extension}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_IMAGE_SIZE_BYTES },
  fileFilter: (_, file, callback) => {
    if (/image\/(jpeg|jpg|png|webp)/i.test(file.mimetype)) {
      callback(null, true);
      return;
    }
    callback(new Error("Only JPG, PNG, or WEBP images are allowed."));
  },
});

const getUploadErrorMessage = (error) => {
  if (error?.code === "LIMIT_FILE_SIZE") {
    return "Image must be 5MB or smaller.";
  }

  return error?.message || "Image upload failed. Please try again.";
};

const startHttpServer = async ({ port }) => {
  const app = express();
  const apolloServer = new ApolloServer({ typeDefs, resolvers });
  await apolloServer.start();

  app.use(cors());
  app.use(express.json());
  app.use("/images/uploads", express.static(uploadDir));

  app.post("/upload", (req, res) => {
    upload.single("image")(req, res, (error) => {
      if (error) {
        res.status(400).json({ error: getUploadErrorMessage(error) });
        return;
      }

      if (!req.file) {
        res.status(400).json({ error: "No image file provided." });
        return;
      }

      res.json({ url: `/images/uploads/${req.file.filename}` });
    });
  });

  app.use("/", expressMiddleware(apolloServer));

  await new Promise((resolve) => {
    app.listen(port, resolve);
  });

  return { url: `http://localhost:${port}/` };
};

module.exports = { startHttpServer };

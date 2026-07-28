"use strict";
// Diem vao thu vien dung chung — re-export moi module cho 3 app.
module.exports = {
  paths: require("./paths"),
  directories: require("./directories"),
  salary: require("./salary"),
  secure: require("./secure"),
  settings: require("./settings"),
  store: require("./store"),
  worker: require("./worker"),
  candidate: require("./candidate"),
  normalize: require("./normalize"),
  excel: require("./excel"),
  phone: require("./phone"),
  match: require("./match"),
  parse: require("./parse"),
  providers: {
    ocr: require("./providers/ocr"),
    ai: require("./providers/ai"),
    address: require("./providers/address"),
    facebook: require("./providers/facebook"),
    tiktok: require("./providers/tiktok"),
    zalo: require("./providers/zalo"),
  },
};

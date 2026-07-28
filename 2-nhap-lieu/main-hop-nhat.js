"use strict";

const path = require("path");
const electron = require("electron");

require("../HoTroTuyenDungVincons/main-runtime").start(electron, {
  shellDir: path.resolve(__dirname, "../HoTroTuyenDungVincons"),
});

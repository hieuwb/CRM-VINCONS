"use strict";

const electron = require("electron");
require("./main-runtime").start(electron, { shellDir: __dirname });

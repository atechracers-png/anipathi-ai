
const { app, BrowserWindow, dialog } = require("electron");
const { spawn } = require("child_process");
const path = require("path");
const http = require("http");

let serverProcess;
let mainWindow;

function startServer() {
  const serverPath = path.join(__dirname, "server.js");

  serverProcess = spawn(process.execPath, [serverPath], {
    cwd: __dirname,
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: "1"
    },
    stdio: "ignore",
    windowsHide: true
  });

  serverProcess.on("error", error => {
    console.error("Could not start Anipathi server:", error);
  });
}

function waitForServer(attempts = 30) {
  return new Promise((resolve, reject) => {
    let count = 0;

    function check() {
      const request = http.get("http://127.0.0.1:3000/api/status", response => {
        response.resume();
        resolve();
      });

      request.on("error", () => {
        count++;
        if (count >= attempts) {
          reject(new Error("Anipathi server did not start."));
        } else {
          setTimeout(check, 500);
        }
      });

      request.setTimeout(1000, () => request.destroy());
    }

    check();
  });
}

async function createWindow() {
  startServer();

  try {
    await waitForServer();
  } catch (error) {
    dialog.showErrorBox(
      "Anipathi could not start",
      "Make sure Ollama is installed and Anipathi's server is working.\n\n" + error.message
    );
    app.quit();
    return;
  }

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: "#10131c",
    title: "Anipathi",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.loadURL("http://127.0.0.1:3000");

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

app.whenReady().then(createWindow);

app.on("window-all-closed", () => {
  if (serverProcess) serverProcess.kill();
  if (process.platform !== "darwin") app.quit();
});

app.on("before-quit", () => {
  if (serverProcess) serverProcess.kill();
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

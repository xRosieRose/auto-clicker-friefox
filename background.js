let clickInterval = null;
let isRunning = false;
let config = {
    x: null,
    y: null,
    delaySec: 5,
    repeat: false,
    tabId: null
};

// Workaround to keep MV3 background script alive during short active intervals
const KEEP_ALIVE_INTERVAL = 20000; 
let keepAliveTimer = setInterval(() => {
    if (isRunning) {
        // Trivial API call to reset the idle worker timer
        chrome.runtime.getPlatformInfo(() => { }); 
    }
}, KEEP_ALIVE_INTERVAL);

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.action === 'SELECTION_MADE') {
        config.x = msg.x;
        config.y = msg.y;
        if (sender.tab) {
            config.tabId = sender.tab.id;
        }
        chrome.storage.local.set({ x: msg.x, y: msg.y, tabId: config.tabId });
        sendResponse({ status: "saved" });
    } 
    else if (msg.action === 'START_TIMER') {
        config.delaySec = msg.delaySec;
        config.repeat = msg.repeat;
        
        chrome.storage.local.get(['x', 'y', 'tabId'], (data) => {
            if (data.x !== undefined && data.y !== undefined && data.tabId) {
                config.x = data.x;
                config.y = data.y;
                config.tabId = data.tabId;
                startTimer();
                sendResponse({ status: "started" });
            } else {
                sendResponse({ status: "error", message: "No area selected." });
            }
        });
        return true; 
    } 
    else if (msg.action === 'STOP_TIMER') {
        stopTimer();
        sendResponse({ status: "stopped" });
    }
    else if (msg.action === 'GET_STATUS') {
        chrome.storage.local.get(['x', 'y'], (data) => {
            sendResponse({ 
                isRunning: isRunning, 
                hasSelection: (data.x !== undefined && data.y !== undefined),
                x: data.x,
                y: data.y
            });
        });
        return true; 
    }
});

// Support for Hotkey start/stop toggle
chrome.commands.onCommand.addListener((command) => {
    if (command === "toggle-auto-clicker") {
        if (isRunning) {
            stopTimer();
        } else {
            chrome.storage.local.get(['delay', 'repeat', 'x', 'y', 'tabId'], (data) => {
                if (data.x !== undefined && data.y !== undefined && data.tabId) {
                    config.x = data.x;
                    config.y = data.y;
                    config.tabId = data.tabId;
                    config.delaySec = data.delay || 5;
                    config.repeat = data.repeat || false;
                    startTimer();
                }
            });
        }
    }
});

function startTimer() {
    if (isRunning) stopTimer();
    isRunning = true;
    
    // Ensure accurate millisecond conversion
    const delayMs = config.delaySec * 1000;
    
    if (config.repeat) {
        clickInterval = setInterval(performClick, delayMs);
    } else {
        clickInterval = setTimeout(() => {
            performClick();
            stopTimer(); // Auto-stop if no repeat
        }, delayMs);
    }
}

function stopTimer() {
    isRunning = false;
    if (clickInterval) {
        clearInterval(clickInterval);
        clearTimeout(clickInterval);
        clickInterval = null;
    }
}

function performClick() {
    if (config.tabId && config.x !== undefined && config.y !== undefined) {
        chrome.tabs.sendMessage(config.tabId, {
            action: 'CLICK_AT',
            x: config.x,
            y: config.y
        }, (response) => {
            // Check for execution failures (e.g., target tab closed or navigated)
            if (chrome.runtime.lastError) {
                console.warn("Target tab unavailable. Auto Clicker stopped.", chrome.runtime.lastError.message);
                stopTimer();
            }
        });
    }
}

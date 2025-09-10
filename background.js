const blockedSites = ["facebook.com", "netflix.com", "instagram.com", "tiktok.com"]; // No need to block manually now

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
    if (changeInfo.status === "complete" && tab.url) {

        if (tab.url.startsWith("chrome://") || tab.url.startsWith("about://")) {
            return;
        }

        // Check if the site is whitelisted
        const isWhitelisted = await new Promise((resolve) => {
            chrome.storage.local.get({ whitelist: [] }, (data) => {
                const whitelist = data.whitelist;
                const url = new URL(tab.url);
                const hostname = url.hostname;
                // Check if any whitelisted site is a substring of the current hostname
                const isWhitelisted = whitelist.some(site => {
                    // Remove www. if present for better matching
                    const cleanHostname = hostname.replace('www.', '');
                    const cleanSite = site.replace('www.', '');
                    return cleanHostname.includes(cleanSite) || cleanSite.includes(cleanHostname);
                });
                resolve(isWhitelisted);
            });
        });

        if (isWhitelisted) {
            return;
        }
        const content = await extractTextFromPage(tabId);
        if (content) {
            const isStudyRelated = await analyzeWithGemini(content, tab.url);
            if (!isStudyRelated) {
                await saveClosedTab(tab.url);
                injectPopupOverlay(tabId);
            }
        }
    }
});

async function extractTextFromPage(tabId) {
    return new Promise((resolve, reject) => {
        chrome.scripting.executeScript({
            target: { tabId },
            function: () => {
                try {
                    return document.body.innerText;
                } catch (e) {
                    return "Error: Unable to extract text";
                }
            }
        }, (results) => {
            if (chrome.runtime.lastError) {
                reject(chrome.runtime.lastError.message);
            } else {
                resolve(results && results[0] ? results[0].result.substring(0, 1000) : "");
            }
        });
    });
}

async function analyzeWithGemini(text, url) {
    return new Promise((resolve) => {
        chrome.storage.local.get(url, async (data) => {
            if (data[url] !== undefined) {
                resolve(data[url]);
                return;
            }

            const apiKey = "AIzaSyCPKj6qYqxs7V-jdANPqM_L3rDgs4vAdzU";
            try {
                const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        contents: [{ parts: [{ text: `Is this text related to study material? Reply with 'yes' or 'no': ${text}` }] }]
                    })
                });

                const responseData = await response.json();

                if (!responseData.candidates || responseData.candidates.length === 0) {
                    resolve(false);
                    return;
                }

                const geminiReply = responseData.candidates[0].content.parts[0]?.text?.trim().toLowerCase();

                const isStudyRelated = geminiReply === "yes";

                chrome.storage.local.set({ [url]: isStudyRelated });

                resolve(isStudyRelated);
            } catch (error) {
                resolve(false);
            }
        });
    });
}


async function injectPopupOverlay(tabId) {
    chrome.scripting.executeScript({
        target: { tabId },
        function: () => {
            let countdown = 2;
            
            // Remove existing popup if already injected
            const existingPopup = document.getElementById("study-popup-overlay");
            if (existingPopup) existingPopup.remove();

            // Create overlay div
            const overlay = document.createElement("div");
            overlay.id = "study-popup-overlay";
            overlay.style.position = "fixed";
            overlay.style.top = "0";
            overlay.style.left = "0";
            overlay.style.width = "100%";
            overlay.style.height = "100%";
            overlay.style.backgroundColor = "rgba(0, 0, 0, 0.85)";
            overlay.style.display = "flex";
            overlay.style.flexDirection = "column";
            overlay.style.alignItems = "center";
            overlay.style.justifyContent = "center";
            overlay.style.zIndex = "9999";
            overlay.style.color = "#ecf0f1";
            overlay.style.fontFamily = "'Arial', sans-serif";
            overlay.style.textAlign = "center";
            overlay.style.backdropFilter = "blur(5px)";
            overlay.style.overflow = "auto";

            // Main container
            const container = document.createElement("div");
            container.style.backgroundColor = "rgba(44, 62, 80, 0.9)";
            container.style.padding = "40px 30px";
            container.style.borderRadius = "15px";
            container.style.boxShadow = "0 0 30px rgba(241, 196, 15, 0.2)";
            container.style.maxWidth = "500px";
            container.style.width = "90%";
            container.style.border = "2px solid #f1c40f";
            container.style.margin = "20px";
            container.style.position = "relative";

            // Speedometer icon
            const speedometerIcon = document.createElement("div");
            speedometerIcon.innerHTML = "🏎️";
            speedometerIcon.style.fontSize = "64px";
            speedometerIcon.style.marginBottom = "20px";
            speedometerIcon.style.animation = "pulse 2s infinite";
            container.appendChild(speedometerIcon);

            // Title
            const title = document.createElement("h2");
            title.textContent = "Focus Mode Alert";
            title.style.color = "#f1c40f";
            title.style.margin = "0 0 15px 0";
            title.style.fontSize = "28px";
            title.style.textTransform = "uppercase";
            title.style.letterSpacing = "2px";
            title.style.textShadow = "0 0 10px rgba(241, 196, 15, 0.5)";
            container.appendChild(title);

            // Message
            const message = document.createElement("div");
            message.style.fontSize = "20px";
            message.style.marginBottom = "30px";
            message.style.lineHeight = "1.5";
            message.style.color = "#ecf0f1";
            message.innerHTML = `This site is not relevant!<br>Closing in <span id="countdown" style="color: #e74c3c; font-weight: bold; font-size: 24px;">${countdown}</span> seconds...`;
            container.appendChild(message);

            // Buttons container
            const buttonsContainer = document.createElement("div");
            buttonsContainer.style.display = "flex";
            buttonsContainer.style.gap = "20px";
            buttonsContainer.style.justifyContent = "center";
            buttonsContainer.style.marginTop = "20px";

            // Stay button
            const stayButton = document.createElement("button");
            stayButton.innerText = "Stay on this site";
            stayButton.style.padding = "15px 30px";
            stayButton.style.fontSize = "16px";
            stayButton.style.backgroundColor = "#27ae60";
            stayButton.style.color = "white";
            stayButton.style.border = "none";
            stayButton.style.borderRadius = "8px";
            stayButton.style.cursor = "pointer";
            stayButton.style.transition = "all 0.3s ease";
            stayButton.style.fontWeight = "bold";
            stayButton.style.textTransform = "uppercase";
            stayButton.style.letterSpacing = "1px";
            stayButton.style.minWidth = "160px";
            stayButton.style.boxShadow = "0 4px 6px rgba(0, 0, 0, 0.2)";
            stayButton.onmouseover = () => {
                stayButton.style.backgroundColor = "#219a52";
                stayButton.style.transform = "translateY(-2px)";
                stayButton.style.boxShadow = "0 6px 8px rgba(0, 0, 0, 0.3)";
            };
            stayButton.onmouseout = () => {
                stayButton.style.backgroundColor = "#27ae60";
                stayButton.style.transform = "translateY(0)";
                stayButton.style.boxShadow = "0 4px 6px rgba(0, 0, 0, 0.2)";
            };

            // Close button
            const closeButton = document.createElement("button");
            closeButton.innerText = "Close now";
            closeButton.style.padding = "15px 30px";
            closeButton.style.fontSize = "16px";
            closeButton.style.backgroundColor = "#e74c3c";
            closeButton.style.color = "white";
            closeButton.style.border = "none";
            closeButton.style.borderRadius = "8px";
            closeButton.style.cursor = "pointer";
            closeButton.style.transition = "all 0.3s ease";
            closeButton.style.fontWeight = "bold";
            closeButton.style.textTransform = "uppercase";
            closeButton.style.letterSpacing = "1px";
            closeButton.style.minWidth = "160px";
            closeButton.style.boxShadow = "0 4px 6px rgba(0, 0, 0, 0.2)";
            closeButton.onmouseover = () => {
                closeButton.style.backgroundColor = "#c0392b";
                closeButton.style.transform = "translateY(-2px)";
                closeButton.style.boxShadow = "0 6px 8px rgba(0, 0, 0, 0.3)";
            };
            closeButton.onmouseout = () => {
                closeButton.style.backgroundColor = "#e74c3c";
                closeButton.style.transform = "translateY(0)";
                closeButton.style.boxShadow = "0 4px 6px rgba(0, 0, 0, 0.2)";
            };

            buttonsContainer.appendChild(stayButton);
            buttonsContainer.appendChild(closeButton);
            container.appendChild(buttonsContainer);
            overlay.appendChild(container);
            document.body.appendChild(overlay);

            // Add animation keyframes
            const style = document.createElement('style');
            style.textContent = `
                @keyframes pulse {
                    0% { transform: scale(1); }
                    50% { transform: scale(1.1); }
                    100% { transform: scale(1); }
                }
            `;
            document.head.appendChild(style);

            // Timer countdown
            const interval = setInterval(() => {
                countdown--;
                document.getElementById("countdown").innerText = countdown;
                if (countdown <= 0) {
                    clearInterval(interval);
                    chrome.runtime.sendMessage({ action: "closeTab" });
                }
            }, 1000);

            // Cancel close if "Stay" is clicked
            stayButton.addEventListener("click", () => {
                clearInterval(interval);
                overlay.remove();
            });

            // Close immediately if "Close now" is clicked
            closeButton.addEventListener("click", () => {
                clearInterval(interval);
                chrome.runtime.sendMessage({ action: "closeTab" });
            });
        }
    });
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === "closeTab") {
        saveClosedTab(sender.tab.url); // Ensure the tab URL is saved before closing
        chrome.tabs.remove(sender.tab.id);
    } else if (request.action === "getClosedTabs") {
        chrome.storage.local.get({ closedTabs: [] }, (data) => {
            sendResponse({ closedTabs: data.closedTabs });
        });
        return true; // Required for asynchronous response
    } else if (request.action === "timerComplete") {
        // Show notification when timer completes
        chrome.notifications.create({
            type: 'basic',
            iconUrl: 'icons/icon48.png',
            title: 'Focus Timer Complete!',
            message: 'Your focus session has ended. Take a short break!'
        });
    }
});


async function saveClosedTab(url) {
    chrome.storage.local.get({ closedTabs: [] }, (data) => {
        const closedTabs = data.closedTabs;
        if (!closedTabs.includes(url)) {
            closedTabs.unshift(url); // Add new closed tab at the beginning
            if (closedTabs.length > 10) closedTabs.pop(); // Keep only the last 10 entries
            chrome.storage.local.set({ closedTabs });
        }
    });
}

// Timer functionality
let timerInterval;
let timeLeft;
let totalDuration;

function formatTime(seconds) {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes.toString().padStart(2, '0')}:${remainingSeconds.toString().padStart(2, '0')}`;
}

function updateTimerDisplay() {
    const timerDisplay = document.getElementById('timerDisplay');
    timerDisplay.textContent = formatTime(timeLeft);
    
    // Update plant growth
    const plant = document.getElementById('plant');
    const progress = 1 - (timeLeft / totalDuration);
    const scale = 0.5 + (progress * 0.5); // Plant grows from 50% to 100% size
    plant.style.transform = `scale(${scale})`;
}

function startTimer() {
    const minutes = parseInt(document.getElementById('timerSelect').value);
    timeLeft = minutes * 60;
    totalDuration = timeLeft;
    
    // Save timer state
    chrome.storage.local.set({
        timerState: {
            isRunning: true,
            timeLeft: timeLeft,
            startTime: Date.now(),
            duration: minutes * 60
        }
    });
    
    document.getElementById('startTimer').disabled = true;
    document.getElementById('stopTimer').disabled = false;
    document.getElementById('timerSelect').disabled = true;
    
    // Reset plant size
    const plant = document.getElementById('plant');
    plant.style.transform = 'scale(0.5)';
    
    updateTimerDisplay();
    
    timerInterval = setInterval(() => {
        timeLeft--;
        updateTimerDisplay();
        
        // Update stored time left
        chrome.storage.local.set({
            timerState: {
                isRunning: true,
                timeLeft: timeLeft,
                startTime: Date.now(),
                duration: minutes * 60
            }
        });
        
        if (timeLeft <= 0) {
            clearInterval(timerInterval);
            chrome.runtime.sendMessage({ action: "timerComplete" });
            resetTimer();
        }
    }, 1000);
}

function stopTimer() {
    clearInterval(timerInterval);
    chrome.storage.local.set({ timerState: null });
    resetTimer();
}

function resetTimer() {
    document.getElementById('startTimer').disabled = false;
    document.getElementById('stopTimer').disabled = true;
    document.getElementById('timerSelect').disabled = false;
    document.getElementById('timerDisplay').textContent = '00:00';
    
    // Reset plant size
    const plant = document.getElementById('plant');
    plant.style.transform = 'scale(0.5)';
}

// Whitelist functionality
function addToWhitelist(url) {
    chrome.storage.local.get({ whitelist: [] }, (data) => {
        const whitelist = data.whitelist;
        if (!whitelist.includes(url)) {
            whitelist.push(url);
            chrome.storage.local.set({ whitelist });
            updateWhitelistDisplay();
        }
    });
}

function removeFromWhitelist(url) {
    chrome.storage.local.get({ whitelist: [] }, (data) => {
        const whitelist = data.whitelist.filter(site => site !== url);
        chrome.storage.local.set({ whitelist });
        updateWhitelistDisplay();
    });
}

function updateWhitelistDisplay() {
    const whitelistList = document.getElementById('whitelistList');
    chrome.storage.local.get({ whitelist: [] }, (data) => {
        whitelistList.innerHTML = '';
        data.whitelist.forEach(url => {
            const item = document.createElement('div');
            item.className = 'whitelist-item';
            item.innerHTML = `
                <span>${url}</span>
                <button class="remove-whitelist">Remove</button>
            `;
            item.querySelector('.remove-whitelist').addEventListener('click', () => removeFromWhitelist(url));
            whitelistList.appendChild(item);
        });
    });
}

// Restore timer state when popup opens
document.addEventListener("DOMContentLoaded", () => {
    // Initialize plant size
    const plant = document.getElementById('plant');
    plant.style.transform = 'scale(0.5)';
    
    // Check for existing timer state
    chrome.storage.local.get('timerState', (data) => {
        if (data.timerState && data.timerState.isRunning) {
            const now = Date.now();
            const elapsed = Math.floor((now - data.timerState.startTime) / 1000);
            timeLeft = Math.max(0, data.timerState.duration - elapsed);
            totalDuration = data.timerState.duration;
            
            if (timeLeft > 0) {
                document.getElementById('startTimer').disabled = true;
                document.getElementById('stopTimer').disabled = false;
                document.getElementById('timerSelect').disabled = true;
                updateTimerDisplay();
                
                timerInterval = setInterval(() => {
                    timeLeft--;
                    updateTimerDisplay();
                    
                    if (timeLeft <= 0) {
                        clearInterval(timerInterval);
                        chrome.runtime.sendMessage({ action: "timerComplete" });
                        resetTimer();
                    }
                }, 1000);
            } else {
                chrome.storage.local.set({ timerState: null });
            }
        }
    });

    // Event listeners for timer controls
    document.getElementById('startTimer').addEventListener('click', startTimer);
    document.getElementById('stopTimer').addEventListener('click', stopTimer);

    // Event listeners for whitelist controls
    document.getElementById('addWhitelist').addEventListener('click', () => {
        const input = document.getElementById('whitelistInput');
        const url = input.value.trim();
        if (url) {
            addToWhitelist(url);
            input.value = '';
        }
    });

    // Load whitelist on popup open
    updateWhitelistDisplay();

    // Existing closed tabs functionality
    chrome.runtime.sendMessage({ action: "getClosedTabs" }, (response) => {
        const list = document.getElementById("closedTabsList");
        list.innerHTML = ""; // Clear previous content

        if (response.closedTabs.length === 0) {
            list.innerHTML = `<li class="empty">No recently closed tabs.</li>`;
        } else {
            response.closedTabs.forEach((url) => {
                const listItem = document.createElement("li");
                listItem.innerHTML = `<a href="${url}" target="_blank">${url}</a>`;
                list.appendChild(listItem);
            });
        }
    });
});

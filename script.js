(() => {
  /* ------------------------------------------------------------------------
     Interactive Focus Session Preview (Blocking · Pomodoro · Stopwatch)
     ------------------------------------------------------------------------ */
  const sessionCard = document.querySelector(".session-card");
  const timerDisplay = document.getElementById("timer-display");
  const statusText = document.getElementById("session-status-text");
  const blockedCountLabel = document.getElementById("blocked-count-label");
  const sessionToggleBtn = document.getElementById("session-toggle-btn");
  const sessionResetBtn = document.getElementById("session-reset-btn");
  const sessionFootnote = document.getElementById("session-footnote");

  const modeTabs = Array.from(document.querySelectorAll(".mode-tab"));
  const blockingControls = document.getElementById("blocking-controls");
  const pomodoroControls = document.getElementById("pomodoro-controls");
  const stopwatchControls = document.getElementById("stopwatch-controls");
  const scheduleControls = document.getElementById("schedule-controls");

  const scheduleStartInput = document.getElementById("schedule-start");
  const scheduleEndInput = document.getElementById("schedule-end");
  const scheduleMeta = document.getElementById("schedule-meta");
  const schedulePreviewBtn = document.getElementById("schedule-preview-btn");

  const warningBanner = document.getElementById("warning-banner");
  const warningCountEl = document.getElementById("warning-count");
  const warningCancelBtn = document.getElementById("warning-cancel-btn");

  const durationPills = Array.from(document.querySelectorAll("#blocking-controls .pill"));
  const pomoPills = Array.from(document.querySelectorAll("[data-pomo-phase]"));
  const pomoMeta = document.getElementById("pomo-meta");

  const lapBtn = document.getElementById("lap-btn");
  const lapList = document.getElementById("lap-list");

  const shieldList = document.getElementById("shield-list");
  const strictLockToggle = document.getElementById("strict-lock-toggle");
  const addBlockTrigger = document.getElementById("add-block-trigger");
  const addBlockForm = document.getElementById("add-block-form");
  const addBlockInput = document.getElementById("add-block-input");

  const downloadPrompt = document.getElementById("download-prompt");
  const downloadPromptText = document.getElementById("download-prompt-text");
  const downloadPromptClose = document.getElementById("download-prompt-close");
  const promptDismissBtn = document.getElementById("prompt-dismiss-btn");
  const promptDownloadBtn = document.getElementById("prompt-download-btn");

  let currentMode = "blocking"; // "blocking" | "pomodoro" | "stopwatch"
  let selectedMinutes = 25;
  let remainingSeconds = selectedMinutes * 60;
  let elapsedSeconds = 0;

  let pomoPhase = "focus"; // "focus" | "short" | "long"
  let pomoMinutes = 25;
  let pomoCycle = 1;
  let lapCount = 0;

  let timerId = null;
  let isRunning = false;
  let warningTimerId = null;
  let warningRemaining = 5;
  let scheduleArmed = false;
  let scheduleCheckId = null;
  let lastTriggeredKey = "";

  function formatTime(totalSeconds) {
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    if (hrs > 0) {
      return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
    }
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  function getShieldItems() {
    return Array.from(shieldList.querySelectorAll("[data-shield]"));
  }

  function updateBlockedCount() {
    const activeCount = getShieldItems().filter((item) => item.classList.contains("is-enabled")).length;
    blockedCountLabel.textContent = `${activeCount} paused`;
  }

  function updateLockState() {
    const locked = isRunning && strictLockToggle.checked && currentMode !== "stopwatch";
    sessionToggleBtn.disabled = locked;
    sessionResetBtn.disabled = locked;
    if (locked) {
      sessionToggleBtn.textContent = "Locked until complete";
      sessionFootnote.textContent = "Strict lock is active—this window stays protected until the timer ends.";
    } else if (isRunning) {
      sessionToggleBtn.textContent =
        currentMode === "stopwatch"
          ? "Pause stopwatch"
          : currentMode === "pomodoro"
            ? pomoPhase === "focus"
              ? "Pause focus"
              : "Pause break"
            : "Pause session";
    }
  }

  function formatScheduleRange() {
    return `${scheduleStartInput.value || "09:00"} – ${scheduleEndInput.value || "11:00"}`;
  }

  function updateScheduleDisplay() {
    const startVal = scheduleStartInput.value || "09:00";
    const endVal = scheduleEndInput.value || "11:00";
    const [sh, sm] = startVal.split(":").map(Number);
    const [eh, em] = endVal.split(":").map(Number);
    let diffMins = eh * 60 + em - (sh * 60 + sm);
    if (diffMins <= 0) diffMins += 24 * 60;
    const hrs = Math.floor(diffMins / 60);
    const mins = diffMins % 60;
    timerDisplay.textContent = hrs > 0 ? `${hrs}h ${String(mins).padStart(2, "0")}m` : `${mins}m`;
    scheduleMeta.textContent = scheduleArmed
      ? `Armed for ${formatScheduleRange()} · 5s warning before start`
      : `Auto-starts daily (${formatScheduleRange()}) with a 5-second warning`;
  }

  function cancelWarningCountdown() {
    if (warningTimerId !== null) {
      window.clearInterval(warningTimerId);
      warningTimerId = null;
    }
    warningBanner.hidden = true;
    warningRemaining = 5;
    warningCountEl.textContent = "5";
  }

  function startWarningCountdown(reason) {
    cancelWarningCountdown();
    downloadPrompt.hidden = true;
    warningRemaining = 5;
    warningCountEl.textContent = String(warningRemaining);
    warningBanner.hidden = false;
    statusText.textContent = "Starting in 5 seconds…";

    warningTimerId = window.setInterval(() => {
      warningRemaining -= 1;
      if (warningRemaining <= 0) {
        cancelWarningCountdown();
        showDownloadPrompt(
          reason ||
            `Your scheduled window (${formatScheduleRange()}) just began after the 5-second warning. Download FocusFlow to auto-block your selected apps and websites on your device.`
        );
        return;
      }
      warningCountEl.textContent = String(warningRemaining);
    }, 1000);
  }

  function renderTimer() {
    if (currentMode === "stopwatch") {
      timerDisplay.textContent = formatTime(elapsedSeconds);
    } else if (currentMode === "schedule") {
      updateScheduleDisplay();
    } else {
      timerDisplay.textContent = formatTime(remainingSeconds);
    }
  }

  function stopInterval() {
    if (timerId !== null) {
      window.clearInterval(timerId);
      timerId = null;
    }
  }

  function updatePomoMeta() {
    if (pomoPhase === "focus") {
      pomoMeta.textContent = `Cycle ${pomoCycle} of 4 · Distractions stay paused during focus`;
    } else if (pomoPhase === "short") {
      pomoMeta.textContent = `Short break · Step away from the screen for a moment`;
    } else {
      pomoMeta.textContent = `Long break · Rest before your next round`;
    }
  }

  function getIdleLabel() {
    if (currentMode === "pomodoro") {
      return pomoPhase === "focus" ? "Start Pomodoro" : "Start break";
    }
    if (currentMode === "stopwatch") {
      return "Start stopwatch";
    }
    if (currentMode === "schedule") {
      return scheduleArmed ? "Turn off auto-start" : "Arm scheduled session";
    }
    return "Start quiet session";
  }

  function resetSession() {
    stopInterval();
    cancelWarningCountdown();
    isRunning = false;
    sessionCard.classList.remove("is-running");
    sessionToggleBtn.disabled = false;
    sessionResetBtn.disabled = false;
    sessionResetBtn.hidden = true;
    lapBtn.disabled = true;

    if (currentMode === "stopwatch") {
      elapsedSeconds = 0;
      lapCount = 0;
      lapList.innerHTML = "";
      lapList.hidden = true;
      statusText.textContent = "Stopwatch ready";
      sessionFootnote.textContent = "Count up your uninterrupted focus time and mark quiet check-in laps.";
    } else if (currentMode === "pomodoro") {
      remainingSeconds = pomoMinutes * 60;
      statusText.textContent = pomoPhase === "focus" ? "Ready for a Pomodoro" : "Ready for a break";
      updatePomoMeta();
      sessionFootnote.textContent = "Alternate focused intervals with calm breaks—no streak pressure.";
    } else if (currentMode === "schedule") {
      statusText.textContent = scheduleArmed ? "Schedule armed" : "Schedule a focus window";
      updateScheduleDisplay();
      sessionFootnote.textContent = "Auto-start triggers a 5-second warning before blocking begins.";
    } else {
      remainingSeconds = selectedMinutes * 60;
      statusText.textContent = "Ready for a quiet window";
      sessionFootnote.textContent =
        "Try toggling items or switching modes to preview how FocusFlow works.";
    }

    sessionToggleBtn.textContent = getIdleLabel();
    renderTimer();
  }

  function switchMode(nextMode) {
    if (nextMode === currentMode) return;
    currentMode = nextMode;

    modeTabs.forEach((tab) => {
      const active = tab.dataset.mode === nextMode;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", String(active));
    });

    blockingControls.hidden = nextMode !== "blocking";
    pomodoroControls.hidden = nextMode !== "pomodoro";
    stopwatchControls.hidden = nextMode !== "stopwatch";
    scheduleControls.hidden = nextMode !== "schedule";
    downloadPrompt.hidden = true;

    resetSession();
  }

  modeTabs.forEach((tab) => {
    tab.addEventListener("click", () => switchMode(tab.dataset.mode));
  });

  durationPills.forEach((pill) => {
    pill.addEventListener("click", () => {
      durationPills.forEach((p) => p.classList.remove("is-active"));
      pill.classList.add("is-active");
      selectedMinutes = Number(pill.dataset.minutes);
      if (!isRunning && currentMode === "blocking") {
        remainingSeconds = selectedMinutes * 60;
        renderTimer();
      }
    });
  });

  pomoPills.forEach((pill) => {
    pill.addEventListener("click", () => {
      pomoPills.forEach((p) => p.classList.remove("is-active"));
      pill.classList.add("is-active");
      pomoPhase = pill.dataset.pomoPhase;
      pomoMinutes = Number(pill.dataset.pomoMinutes);
      if (!isRunning && currentMode === "pomodoro") {
        remainingSeconds = pomoMinutes * 60;
        statusText.textContent = pomoPhase === "focus" ? "Ready for a Pomodoro" : "Ready for a break";
        sessionToggleBtn.textContent = getIdleLabel();
        updatePomoMeta();
        renderTimer();
      }
    });
  });

  // Event delegation for built-in and user-added shield items
  shieldList.addEventListener("click", (event) => {
    const item = event.target.closest("[data-shield]");
    if (!item) return;
    if (isRunning && strictLockToggle.checked && item.classList.contains("is-enabled")) {
      sessionFootnote.textContent = "Strict lock prevents turning off active blocks until the timer ends.";
      return;
    }
    const enabled = item.classList.toggle("is-enabled");
    item.setAttribute("aria-pressed", String(enabled));
    updateBlockedCount();
  });

  strictLockToggle.addEventListener("change", updateLockState);

  addBlockTrigger.addEventListener("click", () => {
    const willShow = addBlockForm.hidden;
    addBlockForm.hidden = !willShow;
    if (willShow) {
      addBlockInput.focus();
    }
  });

  addBlockForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const raw = addBlockInput.value.trim();
    if (!raw) return;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "shield-item is-enabled";
    btn.setAttribute("data-shield", "");
    btn.setAttribute("aria-pressed", "true");

    const info = document.createElement("span");
    info.className = "shield-info";

    const title = document.createElement("span");
    title.className = "shield-title";
    title.textContent = raw;

    const meta = document.createElement("span");
    meta.className = "shield-meta";
    meta.textContent = "Custom block";

    const toggle = document.createElement("span");
    toggle.className = "shield-toggle";
    toggle.setAttribute("aria-hidden", "true");

    info.append(title, meta);
    btn.append(info, toggle);
    shieldList.appendChild(btn);

    addBlockInput.value = "";
    addBlockForm.hidden = true;
    updateBlockedCount();
    sessionFootnote.textContent = `Added “${raw}” to your paused list.`;
  });

  lapBtn.addEventListener("click", () => {
    if (!isRunning || currentMode !== "stopwatch") return;
    lapCount += 1;
    lapList.hidden = false;
    const li = document.createElement("li");
    const label = document.createElement("span");
    label.textContent = `Lap ${lapCount}`;
    const time = document.createElement("span");
    time.textContent = formatTime(elapsedSeconds);
    li.append(label, time);
    lapList.prepend(li);
  });

  function showDownloadPrompt(customMessage) {
    const activeCount = getShieldItems().filter((item) => item.classList.contains("is-enabled")).length;
    if (customMessage) {
      downloadPromptText.textContent = customMessage;
    } else if (currentMode === "pomodoro") {
      downloadPromptText.textContent = `Download the FocusFlow app to run your ${pomoMinutes}-minute Pomodoro cycle and actually pause ${activeCount} selected ${activeCount === 1 ? "distraction" : "distractions"}.`;
    } else if (currentMode === "stopwatch") {
      downloadPromptText.textContent = `Download the FocusFlow app to track live focus sessions and keep ${activeCount} selected ${activeCount === 1 ? "distraction" : "distractions"} quietly blocked.`;
    } else {
      downloadPromptText.textContent = `This page is a preview—it can’t block apps or websites here. Download FocusFlow to run your ${selectedMinutes}-minute session and pause ${activeCount} selected ${activeCount === 1 ? "distraction" : "distractions"} for real.`;
    }
    downloadPrompt.hidden = false;
    statusText.textContent = "Download app to begin";
  }

  function hideDownloadPrompt() {
    downloadPrompt.hidden = true;
    statusText.textContent =
      currentMode === "stopwatch"
        ? "Stopwatch ready"
        : currentMode === "pomodoro"
          ? pomoPhase === "focus"
            ? "Ready for a Pomodoro"
            : "Ready for a break"
          : currentMode === "schedule"
            ? scheduleArmed
              ? "Schedule armed"
              : "Schedule a focus window"
            : "Ready for a quiet window";
  }

  scheduleStartInput.addEventListener("change", updateScheduleDisplay);
  scheduleEndInput.addEventListener("change", updateScheduleDisplay);

  schedulePreviewBtn.addEventListener("click", () => {
    startWarningCountdown();
  });

  warningCancelBtn.addEventListener("click", () => {
    cancelWarningCountdown();
    statusText.textContent = scheduleArmed ? "Schedule armed" : "Warning cancelled";
    sessionFootnote.textContent = "No worries—you cancelled before the session began.";
  });

  function checkScheduledWindow() {
    if (!scheduleArmed) return;
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    const currentHHMM = `${hh}:${mm}`;
    const todayKey = `${now.toDateString()}-${currentHHMM}`;

    if (currentHHMM === scheduleStartInput.value && lastTriggeredKey !== todayKey) {
      lastTriggeredKey = todayKey;
      startWarningCountdown();
    }
  }

  downloadPromptClose.addEventListener("click", hideDownloadPrompt);
  promptDismissBtn.addEventListener("click", hideDownloadPrompt);
  promptDownloadBtn.addEventListener("click", () => {
    openDownloadModal();
  });

  sessionToggleBtn.addEventListener("click", () => {
    if (currentMode === "schedule") {
      scheduleArmed = !scheduleArmed;
      if (scheduleArmed) {
        if (scheduleCheckId === null) {
          scheduleCheckId = window.setInterval(checkScheduledWindow, 1000);
        }
        statusText.textContent = "Schedule armed";
        sessionFootnote.textContent = `Armed for ${formatScheduleRange()}. A 5-second warning will appear automatically at start time.`;
        checkScheduledWindow();
      } else {
        if (scheduleCheckId !== null) {
          window.clearInterval(scheduleCheckId);
          scheduleCheckId = null;
        }
        cancelWarningCountdown();
        statusText.textContent = "Schedule paused";
        sessionFootnote.textContent = "Auto-start is turned off.";
      }
      sessionToggleBtn.textContent = getIdleLabel();
      updateScheduleDisplay();
      return;
    }

    if (!downloadPrompt.hidden) {
      hideDownloadPrompt();
      return;
    }
    showDownloadPrompt();
  });

  sessionResetBtn.addEventListener("click", () => {
    if (isRunning && strictLockToggle.checked && currentMode !== "stopwatch") return;
    resetSession();
  });

  updateBlockedCount();
  updatePomoMeta();
  renderTimer();

  /* ------------------------------------------------------------------------
     Interactive Mindful Pause Screen Demo
     ------------------------------------------------------------------------ */
  const siteChips = Array.from(document.querySelectorAll(".site-chip"));
  const pauseUrl = document.getElementById("pause-url");
  const pauseTitle = document.getElementById("pause-title");
  const pauseText = document.getElementById("pause-text");
  const pauseReturnBtn = document.getElementById("pause-return-btn");
  const pauseWaitBtn = document.getElementById("pause-wait-btn");
  const pauseFeedback = document.getElementById("pause-feedback");

  const pausePrompts = {
    "social.feed": {
      title: "You chose to stay present right now.",
      text: "Take one slow breath. Most impulses to scroll fade in under a minute when you don’t feed them.",
    },
    "video.shorts": {
      title: "Notice the reflex to open a quick clip.",
      text: "One short video rarely stays one. Your quiet session is still holding space for what you started.",
    },
    "news.loop": {
      title: "The headlines will still be there later.",
      text: "Refreshing right now won’t change the news, but it will cost you the thread of your current thought.",
    },
    "group.chat": {
      title: "Nothing urgent is lost by waiting.",
      text: "You can catch up intentionally when this window closes, with your full attention.",
    },
  };

  siteChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      siteChips.forEach((c) => c.classList.remove("is-selected"));
      chip.classList.add("is-selected");
      const site = chip.dataset.site;
      const copy = pausePrompts[site];
      pauseUrl.textContent = site;
      pauseTitle.textContent = copy.title;
      pauseText.textContent = copy.text;
      pauseFeedback.hidden = true;
    });
  });

  pauseReturnBtn.addEventListener("click", () => {
    pauseFeedback.textContent = "Tab quietly closed. Welcome back to what you were doing.";
    pauseFeedback.hidden = false;
  });

  pauseWaitBtn.addEventListener("click", () => {
    pauseFeedback.textContent = "A gentle 2-minute check-in starts after a short pause—no guilt attached.";
    pauseFeedback.hidden = false;
  });

  /* ------------------------------------------------------------------------
     Platform Picker & Download Modal
     ------------------------------------------------------------------------ */
  const platformPills = Array.from(document.querySelectorAll(".platform-pills .pill"));
  const ctaDownloadBtn = document.getElementById("cta-download-btn");
  const downloadModal = document.getElementById("download-modal");
  const modalPlatform = document.getElementById("modal-platform");
  const modalClose = document.getElementById("modal-close");
  const notifyForm = document.getElementById("notify-form");
  const notifyEmail = document.getElementById("notify-email");
  const modalConfirmation = document.getElementById("modal-confirmation");
  const openDownloadBtns = Array.from(document.querySelectorAll("[data-open-download]"));

  let selectedPlatform = "macOS";

  function openDownloadModal() {
    modalPlatform.textContent = selectedPlatform;
    modalConfirmation.hidden = true;
    notifyForm.hidden = false;
    notifyEmail.value = "";
    if (typeof downloadModal.showModal === "function") {
      downloadModal.showModal();
    }
  }

  platformPills.forEach((pill) => {
    pill.addEventListener("click", () => {
      platformPills.forEach((p) => p.classList.remove("is-active"));
      pill.classList.add("is-active");
      selectedPlatform = pill.dataset.platform;
      ctaDownloadBtn.textContent = `Download for ${selectedPlatform}`;
    });
  });

  openDownloadBtns.forEach((btn) => btn.addEventListener("click", openDownloadModal));
  ctaDownloadBtn.addEventListener("click", openDownloadModal);

  modalClose.addEventListener("click", () => {
    downloadModal.close();
  });

  downloadModal.addEventListener("click", (event) => {
    if (event.target === downloadModal) {
      downloadModal.close();
    }
  });

  notifyForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const email = notifyEmail.value.trim();
    if (!email) return;
    notifyForm.hidden = true;
    modalConfirmation.textContent = `Noted. We’ll send one quiet message to ${email} when FocusFlow for ${selectedPlatform} is ready.`;
    modalConfirmation.hidden = false;
  });
})();

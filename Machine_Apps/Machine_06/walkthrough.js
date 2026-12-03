
(() => {
    const panel = document.getElementById("walkthroughContent");
    const intro = document.getElementById("walkthroughLock");
    const button = document.getElementById("walkthroughUnlock");
    const slot = document.getElementById("walkthroughViewer");
    const message = document.getElementById("walkthroughMessage");
    const closeButton = document.getElementById("walkthroughRelock");
    const passwordInput = document.createElement("input");
    const expectedPasswordHash = "31f74d319c5161caef44fc293efde09a4a51b6d5d2bf85b9a93bbc69657bafd9";
    let reader;
    let opening;

    async function sha256(value) {
        const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
        return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
    }

    function close() {
        opening?.abort();
        opening = null;
        reader?.destroy();
        reader = null;
        slot.replaceChildren();
        panel.hidden = true;
        panel.style.display = "none";
        panel.classList.add("hidden");
        intro.classList.remove("hidden");
        intro.hidden = false;
        intro.style.display = "block";
        button.disabled = false;
        passwordInput.value = "";
        message.textContent = "";
    }

    async function open() {
        if (opening || reader) return;
        if (!passwordInput.value) {
            message.textContent = "Enter the walkthrough password.";
            passwordInput.focus();
            return;
        }
        if (!crypto?.subtle || !expectedPasswordHash) {
            message.textContent = "Password verification is unavailable. Refresh the page in a current browser.";
            return;
        }
        button.disabled = true;
        message.textContent = "Checking password…";
        if (await sha256(passwordInput.value) !== expectedPasswordHash) {
            button.disabled = false;
            passwordInput.value = "";
            passwordInput.focus();
            message.textContent = "Incorrect password. Passwords are case-sensitive.";
            return;
        }
        const request = new AbortController();
        opening = request;
        message.textContent = "Opening walkthrough…";
        try {
            const response = await fetch("walkthrough.pdf", {signal: request.signal});
            if (!response.ok) throw Error("Walkthrough unavailable");
            const bytes = new Uint8Array(await response.arrayBuffer());
            if (request.signal.aborted) return;
            panel.hidden = false;
            panel.style.display = "block";
            panel.classList.remove("hidden");
            const currentReader = await window.DFIRPdfReader.open(bytes, slot);
            if (request.signal.aborted) {
                currentReader.destroy();
                return;
            }
            reader = currentReader;
            intro.hidden = true;
            intro.style.display = "none";
            intro.classList.add("hidden");
            message.textContent = "";
        } catch (error) {
            if (request.signal.aborted) return;
            close();
            message.textContent = "The walkthrough could not open. Refresh the page and try again.";
        } finally {
            if (opening === request) opening = null;
            if (!request.signal.aborted) button.disabled = false;
        }
    }

    document.addEventListener("DOMContentLoaded", () => {
        const label = document.createElement("label");
        const row = document.createElement("div");
        label.className = "case-password-label";
        label.htmlFor = "walkthroughPassword";
        label.textContent = "Walkthrough password";
        passwordInput.id = "walkthroughPassword";
        passwordInput.type = "password";
        passwordInput.autocomplete = "current-password";
        passwordInput.spellcheck = false;
        passwordInput.placeholder = "Enter machine password";
        row.className = "case-password-row";
        intro.insertBefore(label, button);
        intro.insertBefore(row, button);
        row.append(passwordInput, button);
        button.textContent = "Unlock PDF";
        close();
        button.addEventListener("click", open);
        passwordInput.addEventListener("keydown", event => {
            if (event.key === "Enter") {
                event.preventDefault();
                open();
            }
        });
        closeButton.addEventListener("click", close);
        const reset = window.resetMachine;
        window.resetMachine = function (...args) {
            const confirmReset = window.confirm;
            let accepted = false;
            window.confirm = (...prompt) => (accepted = confirmReset(...prompt));
            try {
                return reset.apply(this, args);
            } finally {
                window.confirm = confirmReset;
                if (accepted) close();
            }
        };
    });
    window.WalkthroughGate = {unlock: open, lock: close};
    window.addEventListener("pagehide", close);
})();

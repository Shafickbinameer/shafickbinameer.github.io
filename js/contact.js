// Contact form. Checks the fields, then sends the message through
// FormSubmit (formsubmit.co), which emails it to TO with the visitor's
// address as reply-to. The very first message triggers an activation email
// to TO; messages are delivered once that link has been clicked. If the
// service cannot be reached, the visitor gets a link that opens their own
// email app with the message already written.
(() => {
  const form = document.getElementById("contact-form");
  if (!form) return;

  const TO = "shafickasdev@gmail.com";
  const ENDPOINT = `https://formsubmit.co/ajax/${TO}`;

  const status = form.querySelector(".form-status");
  const button = form.querySelector(".send-btn");
  const buttonLabel = button.querySelector("span");
  const fields = {
    name: form.elements.name,
    email: form.elements.email,
    subject: form.elements.subject,
    message: form.elements.message,
  };

  const checks = {
    name: (v) => (v ? "" : "Please add your name."),
    email: (v) =>
      !v ? "Please add your email, so I can reply." : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? "" : "That email doesn't look right.",
    subject: () => "",
    message: (v) => (v ? "" : "Please write a message."),
  };

  const setError = (key, text) => {
    const input = fields[key];
    const box = input.closest(".field");
    box.querySelector(".field-error").textContent = text;
    box.classList.toggle("is-invalid", Boolean(text));
    input.setAttribute("aria-invalid", text ? "true" : "false");
  };

  const validate = (key) => {
    const text = checks[key](fields[key].value.trim());
    setError(key, text);
    return !text;
  };

  // Once a field has shown an error, re-check it as the visitor types.
  Object.keys(fields).forEach((key) => {
    fields[key].addEventListener("input", () => {
      if (fields[key].closest(".field").classList.contains("is-invalid")) validate(key);
    });
  });

  const setSending = (sending) => {
    button.disabled = sending;
    buttonLabel.textContent = sending ? "Sending…" : "Send message";
  };

  // Fallback: a link that opens the visitor's email app, message filled in.
  const mailtoLink = (msg) => {
    const href = `mailto:${TO}?subject=${encodeURIComponent(msg.subject)}&body=${encodeURIComponent(
      `${msg.message}\n\n${msg.name}\n${msg.email}`
    )}`;
    const a = document.createElement("a");
    a.href = href;
    a.textContent = "open your email app with it";
    return a;
  };

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (button.disabled) return;

    const bad = Object.keys(fields).filter((key) => !validate(key));
    if (bad.length) {
      status.textContent = "";
      fields[bad[0]].focus();
      return;
    }

    const msg = {
      name: fields.name.value.trim(),
      email: fields.email.value.trim(),
      subject: fields.subject.value.trim() || `Hello from ${fields.name.value.trim()}`,
      message: fields.message.value.trim(),
    };

    setSending(true);
    status.textContent = "Sending your message…";

    try {
      const res = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          name: msg.name,
          email: msg.email,
          message: msg.message,
          _subject: `Portfolio: ${msg.subject}`,
          _template: "table",
          _honey: form.elements._honey.value,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || String(data.success) !== "true") throw new Error(data.message || `HTTP ${res.status}`);

      form.reset();
      status.textContent = "Thanks, your message is on its way. I usually reply within a couple of days.";
    } catch (err) {
      status.textContent = "Sorry, the message couldn't be sent from here. You can ";
      status.append(mailtoLink(msg), ` instead, or write to ${TO}.`);
    } finally {
      setSending(false);
    }
  });
})();

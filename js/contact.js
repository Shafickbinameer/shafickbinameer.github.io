// Contact form. The site has no server, so sending checks the fields and
// then opens the visitor's email app with the message already written and
// addressed. To receive messages without the email app, post the form to a
// form service here instead of building the mailto link.
(() => {
  const form = document.getElementById("contact-form");
  if (!form) return;

  const TO = "shafickbinameer@gmail.com";
  const status = form.querySelector(".form-status");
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

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const bad = Object.keys(fields).filter((key) => !validate(key));
    if (bad.length) {
      status.textContent = "";
      fields[bad[0]].focus();
      return;
    }

    const name = fields.name.value.trim();
    const email = fields.email.value.trim();
    const subject = fields.subject.value.trim() || `Hello from ${name}`;
    const body = `${fields.message.value.trim()}\n\n${name}\n${email}`;

    window.location.href = `mailto:${TO}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    status.textContent = `Your email app should open with the message ready to send. If it doesn't, write to ${TO}.`;
  });
})();

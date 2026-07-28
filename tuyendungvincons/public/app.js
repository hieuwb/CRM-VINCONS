(function () {
  const data = window.TUYENDUNG_DATA;
  const projectGrid = document.getElementById("projectGrid");
  const projectCount = document.getElementById("projectCount");
  const projectSearch = document.getElementById("projectSearch");
  const projectSelect = document.getElementById("projectSelect");
  const skillSelect = document.getElementById("skillSelect");
  const levelSelect = document.getElementById("levelSelect");
  const mediaGrid = document.getElementById("mediaGrid");
  const salaryList = document.getElementById("salaryList");
  const policySummary = document.getElementById("policySummary");
  const policyGrid = document.getElementById("policyGrid");
  const applyForm = document.getElementById("applyForm");
  const formMessage = document.getElementById("formMessage");
  const chatToggle = document.getElementById("chatToggle");
  const chatPanel = document.getElementById("chatPanel");
  const chatClose = document.getElementById("chatClose");
  const chatLog = document.getElementById("chatLog");
  const chatSuggestions = document.getElementById("chatSuggestions");
  const chatForm = document.getElementById("chatForm");
  const chatInput = document.getElementById("chatInput");

  function option(value, label) {
    const item = document.createElement("option");
    item.value = value;
    item.textContent = label || value;
    return item;
  }

  function fillSelect(select, values, placeholder) {
    select.innerHTML = "";
    select.appendChild(option("", placeholder));
    values.forEach((value) => select.appendChild(option(value)));
  }

  function stripAccents(value) {
    return String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  }

  function parseProject(project) {
    const [name, unit = ""] = project.split(" - TĐ ");
    return { name, unit: unit ? `TĐ ${unit}` : "" };
  }

  function renderProjects(keyword) {
    const term = (keyword || "").toLocaleLowerCase("vi-VN").trim();
    const filtered = data.projects.filter((project) => project.toLocaleLowerCase("vi-VN").includes(term));
    projectGrid.innerHTML = "";
    filtered.forEach((project) => {
      const parsed = parseProject(project);
      const card = document.createElement("article");
      card.className = "project-card";
      card.innerHTML = `
        <span>${parsed.unit}</span>
        <h3>${parsed.name}</h3>
        <button type="button">Chọn dự án</button>
      `;
      card.querySelector("button").addEventListener("click", () => {
        projectSelect.value = project;
        document.getElementById("ung-tuyen").scrollIntoView({ behavior: "smooth", block: "start" });
      });
      projectGrid.appendChild(card);
    });
    projectCount.textContent = `${filtered.length} dự án`;
  }

  function renderSalary() {
    salaryList.innerHTML = "";
    data.salarySteps.forEach((step) => {
      const row = document.createElement("div");
      row.className = "salary-row";
      row.innerHTML = `<span>${step.label}</span><strong>${step.amount}</strong>`;
      salaryList.appendChild(row);
    });
  }

  function renderMedia() {
    mediaGrid.innerHTML = "";
    data.mediaGallery.forEach((item) => {
      const card = document.createElement("article");
      card.className = `media-card ${item.type === "video" ? "media-video" : "media-image"}`;
      const media = item.type === "video"
        ? `<video controls preload="metadata" poster="${item.poster || ""}"><source src="${item.src}" type="video/mp4">Trình duyệt của bạn chưa hỗ trợ video.</video>`
        : `<img src="${item.src}" alt="${item.title}">`;
      card.innerHTML = `
        <div class="media-frame">${media}</div>
        <div class="media-caption">
          <strong>${item.title}</strong>
          <span>${item.description}</span>
        </div>
      `;
      mediaGrid.appendChild(card);
    });
  }

  function renderPolicies() {
    policySummary.innerHTML = "";
    data.policySummary.forEach((item) => {
      const summary = document.createElement("article");
      summary.className = "policy-summary-card";
      summary.innerHTML = `<strong>${item.title}</strong><span>${item.detail}</span>`;
      policySummary.appendChild(summary);
    });

    policyGrid.innerHTML = "";
    data.policies.forEach((group, index) => {
      const card = document.createElement("details");
      card.className = "policy-card";
      if (index === 0) card.open = true;
      const items = group.items.map((item) => `<li><strong>${item.title}</strong><span>${item.detail}</span></li>`).join("");
      card.innerHTML = `
        <summary>
          <span>
            <strong>${group.title}</strong>
            <small>${group.short}</small>
          </span>
          <b class="show-more">${card.open ? "Thu gọn" : "Xem thêm"}</b>
        </summary>
        <ul>${items}</ul>
      `;
      card.addEventListener("toggle", () => {
        card.querySelector(".show-more").textContent = card.open ? "Thu gọn" : "Xem thêm";
      });
      policyGrid.appendChild(card);
    });
  }

  function openChat() {
    chatPanel.hidden = false;
    chatToggle.setAttribute("aria-expanded", "true");
    if (!chatLog.children.length) {
      addChatMessage("bot", "Chào bạn, mình là bot CSKH tuyển dụng VinCons. Bạn có thể hỏi về lương, hồ sơ, dự án, ăn ở, bảo hộ hoặc tăng ca.");
    }
    chatInput.focus();
  }

  function closeChat() {
    chatPanel.hidden = true;
    chatToggle.setAttribute("aria-expanded", "false");
  }

  function addChatMessage(role, text) {
    const message = document.createElement("div");
    message.className = `chat-message ${role}`;
    message.textContent = text;
    chatLog.appendChild(message);
    chatLog.scrollTop = chatLog.scrollHeight;
  }

  function answerQuestion(question) {
    const normalized = stripAccents(question);
    const match = data.chatbotFAQs.find((faq) =>
      faq.keywords.some((keyword) => normalized.includes(stripAccents(keyword)))
    );
    if (match) return match.answer;
    return "Mình chưa chắc câu này. Bạn vui lòng để lại số điện thoại trong form ứng tuyển, cán bộ tuyển dụng sẽ liên hệ tư vấn chi tiết theo dự án và tay nghề của bạn.";
  }

  function renderChatSuggestions() {
    chatSuggestions.innerHTML = "";
    data.chatbotFAQs.slice(0, 6).forEach((faq) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = faq.label;
      button.addEventListener("click", () => {
        openChat();
        addChatMessage("user", faq.label);
        addChatMessage("bot", faq.answer);
      });
      chatSuggestions.appendChild(button);
    });
  }

  async function submitApplication(event) {
    event.preventDefault();
    formMessage.textContent = "";
    formMessage.className = "";

    const payload = Object.fromEntries(new FormData(applyForm).entries());
    const submitButton = applyForm.querySelector("button[type='submit']");
    submitButton.disabled = true;
    submitButton.textContent = "Đang gửi...";

    try {
      const response = await fetch("/api/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        throw new Error(result.error || "Chưa gửi được thông tin.");
      }
      applyForm.reset();
      fillSelect(projectSelect, data.projects, "Chọn dự án");
      fillSelect(skillSelect, data.skills, "Chọn tay nghề");
      fillSelect(levelSelect, data.levels, "Chọn cấp bậc");
      formMessage.textContent = "Đã nhận thông tin. Cán bộ tuyển dụng sẽ liên hệ xác nhận.";
      formMessage.className = "success";
    } catch (error) {
      formMessage.textContent = error.message;
      formMessage.className = "error";
    } finally {
      submitButton.disabled = false;
      submitButton.textContent = "Gửi thông tin";
    }
  }

  fillSelect(projectSelect, data.projects, "Chọn dự án");
  fillSelect(skillSelect, data.skills, "Chọn tay nghề");
  fillSelect(levelSelect, data.levels, "Chọn cấp bậc");
  renderProjects("");
  renderMedia();
  renderSalary();
  renderPolicies();
  renderChatSuggestions();

  projectSearch.addEventListener("input", (event) => renderProjects(event.target.value));
  applyForm.addEventListener("submit", submitApplication);
  chatToggle.addEventListener("click", () => (chatPanel.hidden ? openChat() : closeChat()));
  chatClose.addEventListener("click", closeChat);
  chatForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const question = chatInput.value.trim();
    if (!question) return;
    addChatMessage("user", question);
    chatInput.value = "";
    addChatMessage("bot", answerQuestion(question));
  });
})();

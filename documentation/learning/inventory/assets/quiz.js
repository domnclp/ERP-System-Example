// <div class="quiz" data-answer="2"> with <button>s and a hidden <p class="why">.
// data-answer counts from 1. Pick again until right.
for (const quiz of document.querySelectorAll(".quiz")) {
  const buttons = [...quiz.querySelectorAll("button")];
  const why = quiz.querySelector(".why");
  why.setAttribute("aria-live", "polite");
  buttons.forEach((button, i) => {
    button.type = "button";
    button.addEventListener("click", () => {
      const right = i + 1 === Number(quiz.dataset.answer);
      buttons.forEach((b) => b.classList.remove("right", "wrong"));
      button.classList.add(right ? "right" : "wrong");
      why.textContent = right ? "Right. " + why.dataset.text : "Not yet. Try again.";
      why.hidden = false;
    });
  });
}

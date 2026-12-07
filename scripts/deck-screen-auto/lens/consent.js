// PoC Automation Lens — the person's answer to an app that asks for a capture (0.2.6). Values shown as text only.
// The window opens in the language of the app that asks when it names one of the three (checked again here), else in the
// lens's own choice; the language menu on its bar changes it.
const params = new URLSearchParams(location.search);
document.getElementById('origin').textContent = params.get('origin') ?? '';
document.getElementById('tenant').textContent = params.get('tenant') ?? '';
document.getElementById('screens').textContent = params.get('screens') ?? '';
void globalThis.PvsLensI18n.boot({ preferred: globalThis.PvsLensI18n.pick(params.get('locale')) });
const answer = (value) => () => {
  void chrome.runtime.sendMessage({ type: 'pvs-lens:consent', request: params.get('request'), answer: value });
};
document.getElementById('once').addEventListener('click', answer('once'));
document.getElementById('always').addEventListener('click', answer('always'));
document.getElementById('refuse').addEventListener('click', answer('refuse'));

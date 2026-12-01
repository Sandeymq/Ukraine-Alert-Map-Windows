'use strict';
// Визначення версії Windows за os.release() і можливостей, які від неї залежать.
// Windows 7: 6.1.x, Windows 8: 6.2.x, Windows 8.1: 6.3.x, Windows 10: 10.0.(<22000), Windows 11: 10.0.(>=22000)

function parseRelease(release) {
  const m = /^(\d+)\.(\d+)\.(\d+)/.exec(String(release || ''));
  return m ? { major: +m[1], minor: +m[2], build: +m[3] } : { major: 0, minor: 0, build: 0 };
}

function winInfo(release, platform) {
  const v = parseRelease(release);
  let style = 'win10';
  if (platform !== 'win32') style = 'win10';
  else if (v.major < 6 || (v.major === 6 && v.minor <= 1)) style = 'win7';
  else if (v.major === 6) style = 'win8'; // 6.2 (8) і 6.3 (8.1)
  else if (v.major === 10 && v.build >= 22000) style = 'win11';
  return {
    style,
    major: v.major,
    build: v.build,
    isWin: platform === 'win32',
    toasts: platform === 'win32' && v.major >= 10, // toast-сповіщення з Windows 10; раніше показуємо «бульбашку» трея
    supportsMaterial: platform === 'win32' && v.major === 10 && v.build >= 22621 // Acrylic/Mica: Windows 11 22H2+
  };
}

module.exports = { parseRelease, winInfo };

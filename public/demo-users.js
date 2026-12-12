document.querySelectorAll('.copy').forEach(function (b) {
    b.addEventListener('click', function () {
      var phone = b.previousSibling ? String(b.previousSibling.textContent).trim() : '';
      navigator.clipboard.writeText(phone).then(function () {
        b.textContent = 'copied'; b.classList.add('done');
        setTimeout(function () { b.textContent = 'copy'; b.classList.remove('done'); }, 1200);
      });
    });
  });

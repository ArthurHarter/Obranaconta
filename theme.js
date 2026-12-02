// Aplica o tema salvo antes da pintura (carregado de forma síncrona no <head>).
try { const t = localStorage.getItem('onc:tema'); if (t) document.documentElement.dataset.theme = t; } catch (e) {}

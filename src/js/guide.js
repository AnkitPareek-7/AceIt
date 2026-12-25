/* Guide modal open/close handler */
import { $ } from './config.js';

const dialog = $('guideDialog');

$('guideBtn').addEventListener('click', () => dialog.showModal());
$('guideClose').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });

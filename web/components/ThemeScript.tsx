/** Prima del primo disegno: scelta salvata, altrimenti quella del sistema. */
const SCRIPT = `(function(){var m=matchMedia("(prefers-color-scheme: dark)");function s(){var t;try{t=localStorage.getItem("aria-tema")}catch(e){}document.documentElement.dataset.theme=t==="dark"||t==="light"?t:m.matches?"dark":"light"}s();m.addEventListener("change",s)})()`;

export const ThemeScript = () => <script dangerouslySetInnerHTML={{ __html: SCRIPT }} />;

# who am i?

Веб-синтезатор с четырьмя звуковыми дорожками, XY-панелью и движущимися словами. Начни с выбора мелодии в блоке над названием.

## Запуск

Распакуй архив и открой терминал в папке `who-am-i`. Если папка находится в «Загрузках», на macOS или Linux подойдут эти команды.

```bash
cd ~/Downloads/who-am-i
python3 -m http.server 8000
```

В Windows PowerShell используй эти команды.

```powershell
cd "$HOME\Downloads\who-am-i"
py -m http.server 8000
```

Открой [http://localhost:8000](http://localhost:8000) в браузере. Чтобы остановить сервер, нажми **Ctrl+C** в терминале.

## Файлы

- `index.html` — экран синтезатора.
- `research.html` — управление и разбор референсов.
- `css/style.css` — оформление и адаптация под мобильный экран.
- `js/music.js` — мелодии, паттерны, параметры тембров и слова.
- `js/synth.js` — звук и переключение дорожек.
- `js/interface.js` — кнопки, ползунки, XY-панель и анимация слов.
- `assets/` — фотография и шрифт.

## Загрузка на GitHub

Создай на GitHub пустой репозиторий `who-am-i`. Останови локальный сервер, затем в терминале, открытом в папке проекта, выполни команды. Замени `YOUR-USERNAME` на свой логин на GitHub.

```bash
git init -b main
git add .
git commit -m "Add who am i synthesizer"
git remote add origin https://github.com/YOUR-USERNAME/who-am-i.git
git push -u origin main
```

Для публикации сайта через GitHub Pages в репозитории открой **Settings → Pages**. В разделе **Build and deployment** выбери **Deploy from a branch**, затем ветку **main** и папку **/(root)**. Нажми **Save**.

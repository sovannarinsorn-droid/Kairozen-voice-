# Kairozen Voice Studio

ប្រព័ន្ធបំប្លែងអក្សរទៅជាសំឡេង (Text-to-Speech) គាំទ្រភាសាខ្មែរ និងភាសាផ្សេងទៀតជាង ១០
ប្រើ Microsoft Edge Neural TTS (ឥតគិតថ្លៃ) តាមរយៈ `edge-tts` library។

## មុខងារ
- សម្គាល់ភាសាដោយស្វ័យប្រវត្តិ (Khmer script, Thai, Chinese, Japanese, Korean, Latin → langdetect)
- សំឡេងខ្មែរ ២ (ស្រីមុំ/ស្រី, ពិសិដ្ឋ/ប្រុស) + English, Thai, Vietnamese, Chinese, Japanese, Korean, French
- កែសម្រួលល្បឿន និងសំឡេងខ្ពស់ទាប
- ចាក់ស្តាប់ក្នុងគេហទំព័រ ព្រមទាំងទាញយក MP3
- App icon / favicon ផ្ទាល់ខ្លួន

## ដំណើរការក្នុងម៉ាស៊ីនខ្លួនឯង (local)

```bash
pip install -r requirements.txt
python app.py
```

បើកម៉ាស៊ីនស្វែងរកទៅ `http://localhost:5000`

## Deploy លើ Render

### វិធីទី១ — Blueprint (លឿនបំផុត)
1. ដាក់ project នេះឡើង GitHub repo
2. ចូល [render.com](https://render.com) → **New** → **Blueprint**
3. ភ្ជាប់ repo របស់អ្នក — Render នឹងអាន `render.yaml` ហើយដំឡើងស្វ័យប្រវត្តិ
4. ចុច **Apply** ហើយរង់ចាំ build (~២-៣ នាទី)

### វិធីទី២ — Manual Web Service
1. ចូល Render Dashboard → **New** → **Web Service**
2. ភ្ជាប់ GitHub repo
3. កំណត់ៈ
   - **Runtime**: Python 3
   - **Build Command**: `pip install -r requirements.txt`
   - **Start Command**: `gunicorn app:app --workers 2 --threads 4 --timeout 120 --bind 0.0.0.0:$PORT`
4. **Instance Type**: Free
5. ចុច **Create Web Service**

Render នឹងផ្តល់ URL ដូចជា `https://kairozen-voice.onrender.com`

> **កំណត់សម្គាល់**: គម្រោង Free Plan របស់ Render នឹង "sleep" បន្ទាប់ពី ១៥ នាទីគ្មានគេចូលប្រើ ហើយចំណាយពេលប្រហែល ៣០-៥០ វិនាទីដើម្បីភ្ញាក់ឡើងវិញ។ បើចង់ឲ្យដំណើរការគ្រប់ពេល សូមប្រើ paid plan ឬសេវា ping ខាងក្រៅ (ដូចគម្រោង Koyeb ដែលធ្លាប់ប្រើពីមុន)។

## រចនាសម្ព័ន្ធឯកសារ

```
kairozen-tts/
├── app.py              # Flask backend + edge-tts logic
├── templates/
│   └── index.html      # UI
├── static/
│   ├── style.css
│   ├── app.js
│   ├── icon.svg         # favicon
│   └── icon-180.png     # apple-touch-icon
├── requirements.txt
├── render.yaml          # Render Blueprint
└── README.md
```

## បន្ថែមភាសា / សំឡេងផ្សេងទៀត

កែ dict `VOICES` ក្នុង `app.py` — voice list ពេញលេញអាចរកបាន ដោយដំណើរការ:
```bash
edge-tts --list-voices
```

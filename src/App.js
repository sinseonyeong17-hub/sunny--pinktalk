import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import words1 from "./words1";
import words2 from "./words2";
import words3 from "./words3";
import words4 from "./words4";
import words5 from "./words5";

/* ===============================
   LocalStorage keys
================================= */
const LS_MYWORDS = "PINKTOK_MYWORDS_WEB_V7";
const LS_PROGRESS = "PINKTOK_PROGRESS_WEB_V7";
const LS_REPEAT = "PINKTOK_REPEAT_WEB_V7";

/* ===============================
   Safe localStorage
================================= */
function safeLoad(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function safeSave(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

/* ===============================
   Web TTS
================================= */
const WebTTS = {
  canUse() {
    return typeof window !== "undefined" && "speechSynthesis" in window;
  },

  stop() {
    try {
      window.speechSynthesis.cancel();
    } catch {}
  },

  speak(text, { lang = "en-US", rate = 1, voice = null, onEnd } = {}) {
    const safeText = String(text || "").trim();

    if (!safeText) {
      onEnd?.();
      return;
    }

    if (!this.canUse()) {
      onEnd?.();
      return;
    }

    try {
      window.speechSynthesis.cancel();

      setTimeout(() => {
        try {
          const utterance = new SpeechSynthesisUtterance(safeText);
          utterance.lang = lang;
          utterance.rate = rate;

          if (voice) utterance.voice = voice;

          utterance.onend = () => onEnd?.();
          utterance.onerror = () => onEnd?.();

          window.speechSynthesis.speak(utterance);
        } catch {
          onEnd?.();
        }
      }, 80);
    } catch {
      onEnd?.();
    }
  },
};

function pickBestEnglishVoice() {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return null;
  }

  const voices = window.speechSynthesis.getVoices() || [];

  const preferred = ["en-US", "en-GB", "en"];

  for (const lang of preferred) {
    const list = (voices || []).filter((v) =>
      String(v?.lang || "")
        .toLowerCase()
        .startsWith(String(lang || "").toLowerCase())
    );

    if (list.length > 0) return list[0];
  }

  return (
    voices.find((v) =>
      String(v?.lang || "")
        .toLowerCase()
        .startsWith("en")
    ) || null
  );
}

/* ===============================
   Main App
================================= */
export default function App() {
  const savedProgress = useMemo(() => safeLoad(LS_PROGRESS, null), []);
  const savedMyWords = useMemo(() => safeLoad(LS_MYWORDS, []), []);
  const savedRepeat = useMemo(() => safeLoad(LS_REPEAT, 3), []);

  const [currentPart, setCurrentPart] = useState(
    savedProgress?.currentPart ?? 1
  );
  const [range, setRange] = useState(savedProgress?.range ?? [0, 100]);
  const [currentIndex, setCurrentIndex] = useState(
    typeof savedProgress?.currentIndex === "number"
      ? savedProgress.currentIndex
      : 0
  );

  const [repeatCount, setRepeatCount] = useState(
    [2, 3, 4].includes(savedRepeat) ? savedRepeat : 3
  );

  const [myWords, setMyWords] = useState(
    Array.isArray(savedMyWords) ? savedMyWords : []
  );

  const [isAutoPlaying, setIsAutoPlaying] = useState(false);
  const [isModalVisible, setIsModalVisible] = useState(false);

  const [newWord, setNewWord] = useState({
    word: "",
    sound: "",
    meaning: "",
    example: "",
    translation: "",
  });

  const [englishVoice, setEnglishVoice] = useState(null);

  const isAutoRef = useRef(false);
  const isSpeakingRef = useRef(false);

  useEffect(() => {
    isAutoRef.current = isAutoPlaying;
  }, [isAutoPlaying]);

  useEffect(() => {
    if (!WebTTS.canUse()) return;

    const loadVoices = () => {
      const voice = pickBestEnglishVoice();
      setEnglishVoice(voice);
    };

    loadVoices();

    try {
      window.speechSynthesis.onvoiceschanged = loadVoices;
    } catch {}

    return () => {
      try {
        window.speechSynthesis.onvoiceschanged = null;
      } catch {}
    };
  }, []);

  useEffect(() => {
    safeSave(LS_MYWORDS, myWords);
  }, [myWords]);

  useEffect(() => {
    safeSave(LS_PROGRESS, { currentPart, range, currentIndex });
  }, [currentPart, range, currentIndex]);

  useEffect(() => {
    safeSave(LS_REPEAT, repeatCount);
  }, [repeatCount]);

  const getAllWordsInPart = useCallback(() => {
    if (currentPart === 6) return myWords;

    const parts = {
      1: words1,
      2: words2,
      3: words3,
      4: words4,
      5: words5,
    };

    return Array.isArray(parts[currentPart]) ? parts[currentPart] : [];
  }, [currentPart, myWords]);

  const allWords = useMemo(() => getAllWordsInPart(), [getAllWordsInPart]);

  const currentWords = useMemo(() => {
    const start = Array.isArray(range) ? range[0] : 0;
    const end = Array.isArray(range) ? range[1] : 100;
    return allWords.slice(start, end);
  }, [allWords, range]);

  const item = currentWords[currentIndex] || null;

  useEffect(() => {
    if (currentIndex >= currentWords.length && currentWords.length > 0) {
      setCurrentIndex(0);
    }
  }, [currentIndex, currentWords.length]);

  const stopAll = useCallback(() => {
    WebTTS.stop();
    isSpeakingRef.current = false;
    setIsAutoPlaying(false);
  }, []);

  const speakSequence = useCallback(
    ({ auto = false } = {}) => {
      if (!item) return;
      if (isSpeakingRef.current) return;

      isSpeakingRef.current = true;

      const word = String(item?.word || "");
      const meaning = String(item?.meaning || "");
      const example = String(item?.example || "");
      const translation = String(item?.translation || "");

      const steps = [];

      for (let i = 0; i < repeatCount; i++) {
        steps.push({
          text: word,
          lang: "en-US",
          rate: 0.9,
          voice: englishVoice,
        });

        steps.push({
          text: meaning,
          lang: "ko-KR",
          rate: 1.0,
          voice: null,
        });
      }

      if (example.trim()) {
        steps.push({
          text: example,
          lang: "en-US",
          rate: 0.88,
          voice: englishVoice,
        });
      }

      if (translation.trim()) {
        steps.push({
          text: translation,
          lang: "ko-KR",
          rate: 0.98,
          voice: null,
        });
      }

      let stepIndex = 0;

      const playNext = () => {
        if (auto && !isAutoRef.current) {
          isSpeakingRef.current = false;
          return;
        }

        if (stepIndex >= steps.length) {
          isSpeakingRef.current = false;

          if (auto && isAutoRef.current) {
            setTimeout(() => {
              setCurrentIndex((prev) => {
                const next = prev + 1;
                if (next >= currentWords.length) {
                  setIsAutoPlaying(false);
                  return prev;
                }
                return next;
              });
            }, 900);
          }

          return;
        }

        const s = steps[stepIndex++];

        WebTTS.speak(s.text, {
          lang: s.lang,
          rate: s.rate,
          voice: s.voice,
          onEnd: () => setTimeout(playNext, 180),
        });
      };

      playNext();
    },
    [item, repeatCount, englishVoice, currentWords.length]
  );

  useEffect(() => {
    if (!isAutoPlaying) return;
    if (!currentWords.length) return;

    speakSequence({ auto: true });
  }, [isAutoPlaying, currentIndex, currentWords.length, speakSequence]);

  const onChangePart = (part) => {
    stopAll();
    setCurrentPart(part);
    setCurrentIndex(0);
    setRange([0, 100]);
  };

  const onChangeRange = (nextRange) => {
    stopAll();
    setRange(nextRange);
    setCurrentIndex(0);
  };

  const handleSaveWord = () => {
    const word = String(newWord.word || "").trim();
    const meaning = String(newWord.meaning || "").trim();

    if (!word || !meaning) {
      alert("단어와 뜻은 꼭 입력해주세요.");
      return;
    }

    const saved = {
      word,
      sound: String(newWord.sound || ""),
      meaning,
      example: String(newWord.example || ""),
      translation: String(newWord.translation || ""),
    };

    setMyWords((prev) => [saved, ...prev]);

    setNewWord({
      word: "",
      sound: "",
      meaning: "",
      example: "",
      translation: "",
    });

    setIsModalVisible(false);

    stopAll();
    setCurrentPart(6);
    setRange([0, 100]);
    setCurrentIndex(0);

    alert("저장 완료!");
  };

  const total = allWords.length || 0;
  const displayNo = currentWords.length ? range[0] + currentIndex + 1 : 0;

  return (
    <div style={S.page} className="notranslate">
      <div style={S.app}>
        <div style={S.header}>
          <div style={S.title}>써니의 핑크톡 🌸</div>

          <div style={S.partRow}>
            {[1, 2, 3, 4, 5, 6].map((p) => (
              <button
                key={p}
                onClick={() => onChangePart(p)}
                style={{
                  ...S.partBtn,
                  ...(currentPart === p ? S.partBtnActive : {}),
                }}
              >
                {p === 6 ? "My" : `Part ${p}`}
              </button>
            ))}
          </div>

          {currentPart !== 6 && (
            <div style={S.rangeRow}>
              {[
                [0, 100],
                [100, 200],
                [200, 300],
                [300, 400],
                [400, 500],
              ].map((r, i) => (
                <button
                  key={i}
                  onClick={() => onChangeRange(r)}
                  style={{
                    ...S.rangeBtn,
                    ...(range[0] === r[0] ? S.rangeBtnActive : {}),
                  }}
                >
                  {r[0] + 1}-{r[1]}
                </button>
              ))}
            </div>
          )}
        </div>

        <div style={S.content}>
          {item ? (
            <div style={S.card}>
              <div style={S.counter}>
                {displayNo}/{total}
              </div>

              <div style={S.word}>{String(item?.word || "")}</div>
              <div style={S.pron}>{String(item?.sound || "")}</div>
              <div style={S.meaning}>{String(item?.meaning || "")}</div>

              <div style={S.divider} />

              <div style={S.exampleBox}>
                <div style={S.example}>{String(item?.example || "")}</div>
                <div style={S.translation}>
                  {String(item?.translation || "")}
                </div>
              </div>

              <div style={S.repeatRow}>
                {[2, 3, 4].map((n) => (
                  <button
                    key={n}
                    onClick={() => setRepeatCount(n)}
                    style={{
                      ...S.repeatBtn,
                      ...(repeatCount === n ? S.repeatBtnActive : {}),
                    }}
                  >
                    {n}회
                  </button>
                ))}
              </div>

              <button
                onClick={() => setIsAutoPlaying((prev) => !prev)}
                style={{
                  ...S.bigBtn,
                  ...(isAutoPlaying ? S.bigBtnStop : S.bigBtnStart),
                }}
              >
                {isAutoPlaying ? "자동재생 정지 ✋" : "자동재생 시작 ▶"}
              </button>

              <button
                onClick={() => {
                  setIsAutoPlaying(false);
                  WebTTS.stop();
                  isSpeakingRef.current = false;
                  speakSequence({ auto: false });
                }}
                style={S.listenBtn}
              >
                🔊 지금 듣기
              </button>

              <div style={S.note}>
                영어 → 뜻 반복 후 예문/번역 순서로 재생돼요
              </div>
            </div>
          ) : (
            <div style={S.card}>
              <div style={S.empty}>
                단어장이 비어 있어요. 아래에서 단어를 추가해보세요 🌸
              </div>
            </div>
          )}
        </div>

        <div style={S.footer}>
          <button
            onClick={() => {
              stopAll();
              setCurrentIndex((prev) => Math.max(0, prev - 1));
            }}
            style={S.footerBtn}
          >
            이전
          </button>

          <button
            onClick={() => {
              stopAll();
              setCurrentIndex((prev) =>
                Math.min(currentWords.length - 1, prev + 1)
              );
            }}
            style={{ ...S.footerBtn, ...S.footerBtnMid }}
          >
            다음단어
          </button>

          <button
            onClick={() => setIsModalVisible(true)}
            style={{ ...S.footerBtn, ...S.footerBtnAdd }}
          >
            단어입력
          </button>
        </div>

        {isModalVisible && (
          <div style={S.modalOverlay}>
            <div style={S.modal}>
              <div style={S.modalTitle}>새 단어 추가 💎</div>

              <input
                style={S.input}
                placeholder="단어"
                value={newWord.word}
                onChange={(e) =>
                  setNewWord({ ...newWord, word: e.target.value })
                }
              />

              <input
                style={S.input}
                placeholder="발음 표기"
                value={newWord.sound}
                onChange={(e) =>
                  setNewWord({ ...newWord, sound: e.target.value })
                }
              />

              <input
                style={S.input}
                placeholder="뜻"
                value={newWord.meaning}
                onChange={(e) =>
                  setNewWord({ ...newWord, meaning: e.target.value })
                }
              />

              <textarea
                style={{ ...S.input, height: 90, resize: "none" }}
                placeholder="예문"
                value={newWord.example}
                onChange={(e) =>
                  setNewWord({ ...newWord, example: e.target.value })
                }
              />

              <input
                style={S.input}
                placeholder="예문 번역"
                value={newWord.translation}
                onChange={(e) =>
                  setNewWord({ ...newWord, translation: e.target.value })
                }
              />

              <div style={S.modalBtns}>
                <button
                  style={S.cancelBtn}
                  onClick={() => setIsModalVisible(false)}
                >
                  취소
                </button>
                <button style={S.saveBtn} onClick={handleSaveWord}>
                  저장하기
                </button>
              </div>
            </div>
          </div>
        )}

        <div style={S.bottomSpacer} />
      </div>
    </div>
  );
}

/* ===============================
   Styles
================================= */
const S = {
  page: {
    minHeight: "100vh",
    background: "#ff69b4",
    display: "flex",
    justifyContent: "center",
  },

  app: {
    width: "100%",
    maxWidth: 420,
    minHeight: "100vh",
    position: "relative",
    paddingBottom: 92,
  },

  header: {
    padding: "14px 12px 8px",
  },

  title: {
    textAlign: "center",
    color: "#fff",
    fontWeight: 900,
    fontSize: 22,
    marginBottom: 12,
  },

  partRow: {
    display: "flex",
    gap: 8,
    justifyContent: "center",
    flexWrap: "wrap",
  },

  partBtn: {
    border: "none",
    padding: "10px 14px",
    borderRadius: 999,
    background: "#fff",
    color: "#ff69b4",
    fontWeight: 800,
    cursor: "pointer",
  },

  partBtnActive: {
    background: "#ffd700",
    color: "#fff",
  },

  rangeRow: {
    marginTop: 10,
    display: "flex",
    gap: 8,
    justifyContent: "center",
    flexWrap: "wrap",
  },

  rangeBtn: {
    border: "none",
    padding: "8px 12px",
    borderRadius: 999,
    background: "rgba(255,255,255,0.8)",
    fontWeight: 800,
    cursor: "pointer",
  },

  rangeBtnActive: {
    background: "#8b0000",
    color: "#fff",
  },

  content: {
    padding: "6px 12px 0",
    display: "flex",
    justifyContent: "center",
  },

  card: {
    width: "100%",
    background: "#fff",
    borderRadius: 24,
    padding: 18,
    boxShadow: "0 10px 22px rgba(0,0,0,0.14)",
    textAlign: "center",
  },

  counter: {
    textAlign: "right",
    color: "#cfcfcf",
    fontWeight: 800,
    fontSize: 12,
  },

  word: {
    marginTop: 10,
    fontSize: 31,
    fontWeight: 900,
    color: "#333",
    lineHeight: "38px",
  },

  pron: {
    marginTop: 6,
    fontSize: 15,
    fontWeight: 800,
    color: "#ff69b4",
  },

  meaning: {
    marginTop: 8,
    fontSize: 22,
    fontWeight: 900,
    color: "#444",
  },

  divider: {
    height: 1,
    background: "#f3d7e2",
    margin: "12px 0",
  },

  exampleBox: {
    background: "#f4f4f6",
    borderRadius: 16,
    padding: "14px 12px",
  },

  example: {
    fontStyle: "italic",
    color: "#333",
    lineHeight: "24px",
    fontSize: 18,
    fontWeight: 600,
  },

  translation: {
    marginTop: 8,
    color: "#777",
    fontSize: 13,
    lineHeight: "18px",
  },

  repeatRow: {
    display: "flex",
    justifyContent: "center",
    gap: 10,
    marginTop: 14,
  },

  repeatBtn: {
    border: "none",
    padding: "8px 14px",
    borderRadius: 999,
    background: "#eee",
    fontWeight: 800,
    cursor: "pointer",
  },

  repeatBtnActive: {
    background: "#ffd700",
  },

  bigBtn: {
    width: "100%",
    marginTop: 12,
    height: 56,
    borderRadius: 999,
    border: "none",
    color: "#fff",
    fontSize: 18,
    fontWeight: 900,
    cursor: "pointer",
  },

  bigBtnStart: {
    background: "#8b0000",
  },

  bigBtnStop: {
    background: "#8b0000",
  },

  listenBtn: {
    width: "100%",
    marginTop: 10,
    height: 44,
    borderRadius: 999,
    border: "none",
    background: "#efeff1",
    fontWeight: 800,
    cursor: "pointer",
  },

  note: {
    marginTop: 10,
    fontSize: 11,
    color: "#888",
    lineHeight: "16px",
  },

  empty: {
    fontWeight: 800,
    color: "#666",
    padding: 10,
  },

  footer: {
    position: "fixed",
    left: "50%",
    transform: "translateX(-50%)",
    bottom: 0,
    width: "100%",
    maxWidth: 420,
    display: "flex",
    gap: 8,
    padding: "10px 12px 14px",
    background: "rgba(255,255,255,0.25)",
    backdropFilter: "blur(6px)",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    boxSizing: "border-box",
  },

  footerBtn: {
    flex: 1,
    height: 50,
    borderRadius: 16,
    border: "none",
    background: "#fff",
    fontWeight: 800,
    cursor: "pointer",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  },

  footerBtnMid: {
    background: "#ffd700",
  },

  footerBtnAdd: {
    background: "#8b0000",
    color: "#fff",
  },

  modalOverlay: {
    position: "fixed",
    inset: 0,
    background: "rgba(0,0,0,0.5)",
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
    zIndex: 999,
  },

  modal: {
    width: "100%",
    maxWidth: 420,
    background: "#fff",
    borderRadius: 20,
    padding: 16,
  },

  modalTitle: {
    textAlign: "center",
    fontSize: 18,
    fontWeight: 900,
    color: "#ff69b4",
    marginBottom: 12,
  },

  input: {
    width: "100%",
    boxSizing: "border-box",
    padding: 12,
    borderRadius: 12,
    border: "1px solid #eee",
    background: "#f8f8f8",
    marginBottom: 10,
    fontSize: 14,
    outline: "none",
  },

  modalBtns: {
    display: "flex",
    gap: 8,
    marginTop: 8,
  },

  cancelBtn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    border: "none",
    background: "#eee",
    fontWeight: 800,
    cursor: "pointer",
  },

  saveBtn: {
    flex: 2,
    height: 46,
    borderRadius: 12,
    border: "none",
    background: "#ff69b4",
    color: "#fff",
    fontWeight: 900,
    cursor: "pointer",
  },

  bottomSpacer: {
    height: 8,
  },
};

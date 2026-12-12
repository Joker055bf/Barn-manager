import React, { useState, useEffect, useRef } from 'react';
import { X, Send, Mic, Square, Loader2, Play, Pause, User, ChevronLeft } from 'lucide-react';
import { MessageCircle } from './symIcons';
import { collection, addDoc, query, where, onSnapshot, updateDoc } from 'firebase/firestore';
import { sendPush } from '../services/pushService';
import { app, db } from '../firebase';
import { generateId } from '../utils/animalHelpers';
import { User as UserType, UserMessage } from '../types';

import { tr, isEnglish, appLocale } from '../constants/i18n';

interface ChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserType | null;
  users: UserType[];
}

const DoubleCheck = ({ read, isMe }: { read: boolean; isMe: boolean }) => {
  const color = read ? 'text-[#34B7F1]' : (isMe ? 'text-white/50' : 'text-gray-400');
  return (
    <svg className={`w-3.5 h-3.5 shrink-0 ${color}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 12l3.5 3.5L13 8" />
      <path d="M7 12l3.5 3.5L20 8" />
    </svg>
  );
};

const get20Peaks = (recordedPeaks?: number[]) => {
  const defaultPeaks = [6, 12, 8, 14, 20, 10, 16, 22, 14, 8, 12, 18, 10, 14, 20, 14, 10, 16, 12, 6];
  if (!recordedPeaks || recordedPeaks.length === 0) {
    return defaultPeaks;
  }
  const targetCount = 20;
  const result: number[] = [];
  for (let i = 0; i < targetCount; i++) {
    const index = Math.floor((i / targetCount) * recordedPeaks.length);
    result.push(recordedPeaks[index] || 4);
  }
  return result;
};

const AudioPlayer = ({ url, isMe, peaks }: { url: string; isMe: boolean; peaks?: number[] }) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState<number>(0);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const audio = new Audio(url);
    audioRef.current = audio;

    const onLoadedMetadata = () => {
      if (audio.duration && isFinite(audio.duration)) {
        setDuration(audio.duration);
      }
    };

    const onTimeUpdate = () => {
      setCurrentTime(audio.currentTime);
      if (audio.duration) {
        setProgress((audio.currentTime / audio.duration) * 100);
      }
    };

    const onEnded = () => {
      setIsPlaying(false);
      setProgress(0);
      setCurrentTime(0);
    };

    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('ended', onEnded);

    if (audio.readyState >= 1) {
      onLoadedMetadata();
    }

    return () => {
      audio.pause();
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('ended', onEnded);
      audioRef.current = null;
    };
  }, [url]);

  const togglePlay = () => {
    if (audioRef.current) {
      if (isPlaying) {
        audioRef.current.pause();
        setIsPlaying(false);
      } else {
        audioRef.current.play()
          .then(() => {
            setIsPlaying(true);
          })
          .catch((err) => {
            console.error("Audio playback error:", err);
            setIsPlaying(false);
          });
      }
    }
  };

  const displayPeaks = get20Peaks(peaks);

  const formatDuration = (secs: number) => {
    if (isNaN(secs) || !isFinite(secs)) return '0:00';
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div className="flex flex-col gap-0.5 w-[140px] select-none" dir={isEnglish ? 'ltr' : 'rtl'}>
      <div className="flex items-center gap-1.5">
        <button
          onClick={togglePlay}
          className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 hover:scale-105 active:scale-95 transition-all shadow cursor-pointer ${
            isMe ? 'bg-white text-brand-500' : 'bg-brand-500 text-white'
          }`}
        >
          {isPlaying ? <Pause size={10} fill="currentColor" stroke="none" /> : <Play size={10} className="ms-0.5" fill="currentColor" stroke="none" />}
        </button>

        <div className="flex-1 flex items-center gap-[2px] h-6 px-1 relative justify-center shrink-0">
          {displayPeaks.map((peakHeight, i) => {
            const isPlayed = i < Math.floor((progress / 100) * displayPeaks.length);

            let barColor = 'bg-gray-300 dark:bg-slate-700';
            if (isMe) {
              barColor = isPlayed ? 'bg-white' : 'bg-white/40';
            } else {
              barColor = isPlayed ? 'bg-brand-500 dark:bg-orange-500' : 'bg-gray-300 dark:bg-slate-700';
            }

            return (
              <div
                key={i}
                className={`w-[2px] rounded-full transition-all duration-150 ${barColor}`}
                style={{ height: `${Math.max(4, peakHeight * 0.8)}px` }}
              />
            );
          })}
        </div>
      </div>

      <div className="flex justify-between items-center px-1 text-[10px] font-bold opacity-75">
        <span className={isMe ? 'text-white' : 'text-gray-500'}>
          {formatDuration(isPlaying ? currentTime : duration)}
        </span>
      </div>
    </div>
  );
};

const isValidAvatar = (av?: string) => !!av && (av.startsWith('data:') || av.startsWith('http') || av.startsWith('/'));

export const ChatModal: React.FC<ChatModalProps> = ({ isOpen, onClose, currentUser, users, unreadCounts = {} }) => {
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [messages, setMessages] = useState<UserMessage[]>([]);
  const [inputText, setInputText] = useState('');

  // Audio recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [isUploading, setIsUploading] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const recordedPeaksRef = useRef<number[]>([]);
  const recordingIntervalRef = useRef<any>(null);
  const audioContextRef = useRef<AudioContext | null>(null);

  const isOwner = currentUser?.role === 'owner';

  // For workers, the chat is directly with their owner
  useEffect(() => {
    if (isOpen && !isOwner && currentUser?.ownerId) {
      setSelectedUserId(currentUser.ownerId);
    }
  }, [isOpen, isOwner, currentUser]);

  const chatId = currentUser && selectedUserId ? [currentUser.id, selectedUserId].sort().join('_') : null;

  useEffect(() => {
    if (!isOpen || !chatId) return;

    // Remove orderBy to avoid silent index failures, sort in-memory
    const q = query(
      collection(db, 'chat_messages'),
      where('chatId', '==', chatId)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const msgs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as UserMessage));

      // Sort ascending in memory by timestamp string
      msgs.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

      setMessages(msgs);

      // Mark as read
      snapshot.docs.forEach(docSnap => {
        const data = docSnap.data();
        if (data.receiverId === currentUser?.id && data.read === false) {
          // updateDoc is async, so a try/catch around it never sees the rejection.
          updateDoc(docSnap.ref, { read: true }).catch(e => console.error("Failed to mark as read", e));
        }
      });

      setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    }, (err) => console.error('Chat sync error:', err));

    return () => unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, chatId, currentUser?.id]);

  useEffect(() => {
    if (isRecording) {
      timerRef.current = setInterval(() => {
        setRecordingTime(prev => {
          if (prev >= 45) { // 45 seconds max recording
            stopRecording();
            return prev;
          }
          return prev + 1;
        });
      }, 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
      setRecordingTime(0);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isRecording]);

  if (!isOpen || !currentUser) return null;

  const notifyUser = (receiverId: string, text: string) => {
    const receiver = users?.find(u => u.id === receiverId);
    if (receiver?.fcmToken) {
      sendPush(receiverId, tr('💬 رسالة من {0}', currentUser.name), text, 'chat')
        .catch(err => console.error('Failed to trigger push:', err));
    }
  };

  const handleSendText = async () => {
    if (!inputText.trim() || !chatId || !selectedUserId) return;

    const text = inputText;
    setInputText('');

    await addDoc(collection(db, 'chat_messages'), {
      chatId,
      senderId: currentUser.id,
      receiverId: selectedUserId,
      type: 'text',
      content: text,
      timestamp: new Date().toISOString(),
      read: false
    });

    notifyUser(selectedUserId, text);
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });

      let options = {};
      let mimeType = 'audio/webm';
      if (MediaRecorder.isTypeSupported('audio/mp4')) {
        options = { mimeType: 'audio/mp4' };
        mimeType = 'audio/mp4';
      } else if (MediaRecorder.isTypeSupported('audio/aac')) {
        options = { mimeType: 'audio/aac' };
        mimeType = 'audio/aac';
      } else if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
        options = { mimeType: 'audio/webm;codecs=opus' };
        mimeType = 'audio/webm;codecs=opus';
      } else if (MediaRecorder.isTypeSupported('audio/ogg;codecs=opus')) {
        options = { mimeType: 'audio/ogg;codecs=opus' };
        mimeType = 'audio/ogg;codecs=opus';
      } else if (MediaRecorder.isTypeSupported('audio/wav')) {
        options = { mimeType: 'audio/wav' };
        mimeType = 'audio/wav';
      }

      const mediaRecorder = new MediaRecorder(stream, {
        ...options,
        audioBitsPerSecond: 128000 // 128 kbps high quality audio
      });
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      // Set up Audio Analyser to capture real-time pitch/volume levels
      try {
        const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
        audioContextRef.current = audioContext;
        const source = audioContext.createMediaStreamSource(stream);
        const analyser = audioContext.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);

        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        recordedPeaksRef.current = [];

        const intervalId = setInterval(() => {
          analyser.getByteFrequencyData(dataArray);
          let sum = 0;
          let activeBins = 0;
          for (let i = 0; i < dataArray.length; i++) {
            if (dataArray[i] > 0) {
              sum += dataArray[i];
              activeBins++;
            }
          }
          const average = activeBins > 0 ? sum / activeBins : 0;
          // Map average volume (0-255) to a nice visual height (4px to 24px)
          const mappedHeight = Math.max(4, Math.min(24, Math.round((average / 128) * 20) + 4));
          recordedPeaksRef.current.push(mappedHeight);
        }, 120);
        recordingIntervalRef.current = intervalId;
      } catch (analyserError) {
        console.error("Error setting up audio analyser:", analyserError);
      }

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: mimeType });
        stream.getTracks().forEach(track => track.stop());
        await uploadAudio(audioBlob, [...recordedPeaksRef.current]);
      };

      mediaRecorder.start();
      setIsRecording(true);
    } catch (error) {
      console.error("Error accessing microphone:", error);
      alert(tr("لا يمكن الوصول إلى الميكروفون. تأكد من إعطاء الصلاحيات."));
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);

      if (recordingIntervalRef.current) {
        clearInterval(recordingIntervalRef.current);
        recordingIntervalRef.current = null;
      }
      if (audioContextRef.current) {
        audioContextRef.current.close().catch(() => {});
        audioContextRef.current = null;
      }
    }
  };

  // Voice messages go to Firebase Storage (storage.rules: only the two chat members); the message
  // stores the download URL. Inline base64 in Firestore is kept only as a fallback for short clips
  // when Storage is unavailable, because a Firestore document is capped at 1 MiB.
  const blobToDataUrl = (blob: Blob) => new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

  const uploadAudio = async (blob: Blob, peaks: number[]) => {
    if (!chatId || !selectedUserId || !currentUser) return;
    setIsUploading(true);
    try {
      let content: string;
      try {
        const { getStorage, ref, uploadBytes, getDownloadURL } = await import('firebase/storage');
        const type = blob.type || 'audio/webm';
        const ext = type.includes('mp4') || type.includes('aac') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm';
        const fileRef = ref(getStorage(app), `chat_audio/${chatId}/${generateId()}.${ext}`);
        await uploadBytes(fileRef, blob, { contentType: type });
        content = await getDownloadURL(fileRef);
      } catch (storageError) {
        console.warn('Voice upload to Storage failed, sending inline instead:', storageError);
        content = await blobToDataUrl(blob);
        if (content.length > 900_000) {
          alert(tr("المقطع الصوتي طويل جداً. سجّل رسالة أقصر وأعد المحاولة."));
          return;
        }
      }
      await addDoc(collection(db, 'chat_messages'), {
        chatId,
        senderId: currentUser.id,
        receiverId: selectedUserId,
        type: 'audio',
        content,
        peaks,
        timestamp: new Date().toISOString(),
        read: false
      });
      notifyUser(selectedUserId, tr('رسالة صوتية 🎤'));
    } catch (error) {
      console.error("Error sending voice message:", error);
      alert(tr("فشل في حفظ المقطع الصوتي في قاعدة البيانات."));
    } finally {
      setIsUploading(false);
    }
  };

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  // If owner and no user selected, show list of workers
  if (isOwner && !selectedUserId) {
    const workers = users
      .filter(u => u.role === 'worker')
      .sort((x, y) => (unreadCounts[y.id] || 0) - (unreadCounts[x.id] || 0) || x.name.localeCompare(y.name, 'ar'));
    const totalUnread = workers.reduce((n, w) => n + (unreadCounts[w.id] || 0), 0);
    const TINTS = ['bg-emerald-100 text-emerald-700', 'bg-sky-100 text-sky-700', 'bg-amber-100 text-amber-700', 'bg-rose-100 text-rose-700', 'bg-violet-100 text-violet-700', 'bg-teal-100 text-teal-700'];
    const tint = (id: string) => TINTS[[...id].reduce((h, c) => h + c.charCodeAt(0), 0) % TINTS.length];
    return (
      <div className="modal-backdrop fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in" dir={isEnglish ? 'ltr' : 'rtl'}>
        <div className="bg-paper w-full max-w-md max-h-[80vh] supports-[height:100dvh]:max-h-[80dvh] rounded-card shadow-2xl overflow-hidden flex flex-col dark:bg-slate-950 animate-scale-in">
          <div className="home-hero px-5 py-4 text-white flex justify-between items-center shrink-0">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-orange-200">
                <MessageCircle size={22} />
              </span>
              <div className="leading-tight text-start">
                <h3 className="font-bold text-base text-white">{tr("المحادثات")}</h3>
                <p className="text-[11px] text-white/60 font-semibold mt-0.5">
                  {tr("{0} عامل", workers.length)}{totalUnread > 0 ? ` · ${tr("{0} رسالة جديدة", totalUnread)}` : ''}
                </p>
              </div>
            </div>
            <button onClick={onClose} className="w-9 h-9 flex items-center justify-center rounded-xl bg-white/10 text-white/80 hover:bg-white/20 transition cursor-pointer" aria-label={tr("إغلاق")}>
              <X size={20} />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-4 custom-scrollbar bg-paper dark:bg-slate-900/40">
            {workers.length === 0 ? (
              <div className="text-center py-12 text-gray-400 text-xs font-bold">{tr("لا يوجد عمال مضافين حالياً للمراسلة.")}</div>
            ) : (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-sm divide-y divide-gray-100 dark:divide-slate-800 overflow-hidden">
                {workers.map(worker => {
                  const unread = unreadCounts[worker.id] || 0;
                  return (
                    <button
                      key={worker.id}
                      onClick={() => setSelectedUserId(worker.id)}
                      className="w-full flex items-center gap-3 px-4 py-3 text-start cursor-pointer hover:bg-gray-50 active:bg-gray-100 dark:hover:bg-slate-800/60 transition-colors"
                    >
                      <span className="relative shrink-0">
                        {isValidAvatar(worker.avatar) ? (
                          <img src={worker.avatar} className="w-12 h-12 rounded-full object-cover" alt={worker.name} />
                        ) : (
                          <span className={`w-12 h-12 rounded-full flex items-center justify-center text-lg font-black ${tint(worker.id)}`}>
                            {worker.name.trim().charAt(0) || '؟'}
                          </span>
                        )}
                        {unread > 0 && <span className="absolute -top-0.5 -end-0.5 w-3.5 h-3.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900" />}
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className={`block text-[15px] truncate ${unread ? 'font-black text-gray-900 dark:text-white' : 'font-bold text-gray-800 dark:text-gray-100'}`}>{worker.name}</span>
                        <span className={`block text-xs mt-0.5 truncate ${unread ? 'font-bold text-emerald-600 dark:text-emerald-400' : 'font-semibold text-gray-400'}`}>
                          {unread ? tr("{0} رسالة جديدة", unread) : tr("لا رسائل جديدة")}
                        </span>
                      </span>
                      {unread > 0 ? (
                        <span className="min-w-[24px] h-6 px-1.5 rounded-full bg-emerald-500 text-white text-xs font-black flex items-center justify-center tabular-nums shrink-0">{unread}</span>
                      ) : (
                        <ChevronLeft size={18} className="text-gray-300 shrink-0 ltr:rotate-180" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  const selectedUser = users.find(u => u.id === selectedUserId);
  const peer = isOwner ? selectedUser : users.find(u => u.role === 'owner');
  const peerName = isOwner ? (selectedUser?.name || '') : (peer?.name || tr("المالك والمشرف"));
  const dayLabel = (t: string) => {
    const d = new Date(t), now = new Date();
    const same = (x: Date, y: Date) => x.toDateString() === y.toDateString();
    if (same(d, now)) return tr("اليوم");
    if (same(d, new Date(now.getTime() - 86400000))) return tr("أمس");
    return d.toLocaleDateString(appLocale, { weekday: 'long', day: 'numeric', month: 'long', numberingSystem: 'latn' });
  };

  return (
    <div className="modal-backdrop fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in" dir={isEnglish ? 'ltr' : 'rtl'}>
      <div className="bg-paper w-full max-w-md h-[80vh] supports-[height:100dvh]:h-[80dvh] rounded-card shadow-2xl overflow-hidden flex flex-col dark:bg-slate-950">

        {/* Header */}
        <div className="home-hero px-4 py-3 text-white flex items-center gap-3 shrink-0">
          {isOwner && (
            <button onClick={() => setSelectedUserId(null)} className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0 transition" aria-label={tr("رجوع")}>
              <ChevronLeft size={20} className="rotate-180 ltr:rotate-0" />
            </button>
          )}
          {isValidAvatar(peer?.avatar) ? (
            <img src={peer?.avatar} className="w-10 h-10 rounded-full object-cover border-2 border-white/20 shrink-0" alt={peerName} />
          ) : (
            <span className="w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center text-base font-black shrink-0">
              {peerName.trim().charAt(0) || <User size={18} />}
            </span>
          )}
          <div className="flex-1 min-w-0 leading-tight text-start">
            <h3 className="font-bold text-[15px] text-white truncate">{peerName}</h3>
            <p className="text-[11px] text-white/60 font-semibold mt-0.5">{isOwner ? tr("عامل") : tr("المالك")}</p>
          </div>
          <button onClick={onClose} className="w-9 h-9 rounded-xl bg-white/10 text-white/80 hover:bg-white/20 flex items-center justify-center shrink-0 transition" aria-label={tr("إغلاق")}>
            <X size={20} />
          </button>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-3 py-4 custom-scrollbar bg-[#f3f1ea] dark:bg-slate-900/40">
          {messages.length === 0 && !isUploading && (
            <div className="h-full flex flex-col items-center justify-center text-center text-gray-400 gap-2">
              <span className="w-14 h-14 rounded-full bg-white dark:bg-slate-800 flex items-center justify-center text-brand-500 shadow-sm"><MessageCircle size={26} /></span>
              <p className="text-sm font-bold">{tr("ابدأ المحادثة مع {0}", peerName)}</p>
            </div>
          )}
          <div className="space-y-1.5">
            {messages.map((msg, i) => {
              const isMe = msg.senderId === currentUser.id;
              const prev = messages[i - 1];
              const newDay = !prev || new Date(prev.timestamp).toDateString() !== new Date(msg.timestamp).toDateString();
              const grouped = !newDay && prev && prev.senderId === msg.senderId;
              return (
                <React.Fragment key={msg.id}>
                  {newDay && (
                    <div className="flex justify-center py-2">
                      <span className="text-[11px] font-bold text-gray-500 bg-white/80 dark:bg-slate-800 dark:text-gray-400 px-3 py-1 rounded-full shadow-sm">{dayLabel(msg.timestamp)}</span>
                    </div>
                  )}
                  <div className={`flex ${isMe ? 'justify-end' : 'justify-start'} ${grouped ? '' : 'pt-1.5'}`}>
                    <div className={`px-3 pt-2 pb-1.5 shadow-sm ${msg.type === 'audio' ? 'w-[180px] max-w-full' : 'max-w-[78%]'} ${
                      isMe
                        ? `bg-brand-600 text-white rounded-2xl ${grouped ? '' : 'rounded-se-md'} dark:bg-orange-500 dark:text-slate-950`
                        : `bg-white text-gray-800 rounded-2xl ${grouped ? '' : 'rounded-ss-md'} dark:bg-slate-800 dark:text-gray-100`
                    }`}>
                      {msg.type === 'text' ? (
                        <p className="text-sm font-semibold leading-relaxed break-words whitespace-pre-wrap text-start">{msg.content}</p>
                      ) : (
                        <AudioPlayer url={msg.content} isMe={isMe} peaks={msg.peaks} />
                      )}
                      <div className={`flex items-center justify-end gap-1 mt-0.5 ${isMe ? 'text-white/70 dark:text-slate-900/60' : 'text-gray-400'}`}>
                        <span className="text-[10px] font-bold tabular-nums">
                          {new Date(msg.timestamp).toLocaleTimeString(appLocale, { hour: 'numeric', minute: '2-digit', numberingSystem: 'latn' })}
                        </span>
                        {isMe && <DoubleCheck read={msg.read} isMe={isMe} />}
                      </div>
                    </div>
                  </div>
                </React.Fragment>
              );
            })}
          </div>
          {isUploading && (
            <div className="flex justify-end mt-2">
              <div className="bg-brand-600 text-white rounded-2xl px-3 py-2 flex items-center gap-2 shadow-sm opacity-90 animate-pulse">
                <Loader2 size={14} className="animate-spin" />
                <span className="text-xs font-bold">{tr("جاري إرسال التسجيل...")}</span>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input Area */}
        <div className="p-3 bg-white border-t border-gray-100 dark:bg-slate-900 dark:border-slate-800 shrink-0">
          {isRecording ? (
            <div className="flex items-center gap-3 p-1.5 bg-red-50 dark:bg-red-950/20 rounded-2xl border border-red-100 dark:border-red-900/30 animate-pulse">
              <div className="w-2.5 h-2.5 rounded-full bg-red-500 animate-ping me-1 shrink-0"></div>
              <span className="text-red-500 font-extrabold flex-1 text-xs">{formatTime(recordingTime)}</span>
              <button onClick={stopRecording} className="w-10 h-10 rounded-xl bg-red-500 text-white flex items-center justify-center hover:bg-red-600 transition shrink-0 cursor-pointer shadow-sm">
                <Square size={16} fill="currentColor" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <div className="flex-1 flex items-center h-12 bg-gray-50 border border-gray-200 rounded-full ps-4 pe-1 focus-within:border-brand-500 focus-within:bg-white transition dark:bg-slate-800 dark:border-slate-700">
                <input
                  type="text"
                  value={inputText}
                  onChange={e => setInputText(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleSendText()}
                  placeholder={tr("اكتب رسالة هنا...")}
                  className="flex-1 min-w-0 bg-transparent text-sm font-semibold outline-none dark:text-white"
                />
                <button
                  onClick={startRecording}
                  className="w-10 h-10 rounded-full text-gray-500 hover:bg-gray-100 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-slate-700 flex items-center justify-center shrink-0 transition cursor-pointer"
                  aria-label={tr("تسجيل صوتي")}
                >
                  <Mic size={20} />
                </button>
              </div>
              <button
                onClick={handleSendText}
                disabled={!inputText.trim()}
                className="w-12 h-12 rounded-full bg-brand-600 hover:bg-brand-700 text-white shrink-0 flex items-center justify-center shadow-md transition active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer dark:bg-orange-500 dark:text-slate-950"
                aria-label={tr("إرسال")}
              >
                <Send size={19} className="rtl:-scale-x-100" />
              </button>
            </div>
          )}
        </div>

      </div>
    </div>
  );
};

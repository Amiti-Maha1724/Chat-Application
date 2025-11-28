const socket = io();
let mySocketId = '';

// ===== VOICE FUNCTIONALITY =====
let recognition = null;
let mediaRecorder = null;
let audioChunks = [];
let isListening = false;
let isRecording = false;
let recordingTimer = null;
let recordingStartTime = 0;

// Initialize speech recognition for voice-to-text
function initSpeechRecognition() {
  if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    recognition = new SpeechRecognition();
    
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = 'en-US';

    recognition.onstart = function() {
      isListening = true;
      updateVoiceButtons();
      showVoiceStatus('Listening... Speak now', 'listening');
    };

    recognition.onresult = function(event) {
      const transcript = Array.from(event.results)
        .map(result => result[0])
        .map(result => result.transcript)
        .join('');

      document.getElementById('input').value = transcript;
    };

    recognition.onerror = function(event) {
      console.error('Speech recognition error:', event.error);
      showVoiceStatus(`Error: ${event.error}`, 'error');
      stopListening();
    };

    recognition.onend = function() {
      stopListening();
      showVoiceStatus('Click microphone to speak', 'idle');
    };
  } else {
    showVoiceStatus('Voice input not supported in this browser', 'error');
    document.getElementById('voice-input-btn').style.display = 'none';
  }
}

// Initialize voice recording for voice notes
async function initVoiceRecording() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    mediaRecorder = new MediaRecorder(stream);
    
    mediaRecorder.ondataavailable = (event) => {
      audioChunks.push(event.data);
    };

    mediaRecorder.onstop = () => {
      const audioBlob = new Blob(audioChunks, { type: 'audio/wav' });
      sendVoiceNote(audioBlob);
      audioChunks = [];
    };

    return true;
  } catch (error) {
    console.error('Error accessing microphone:', error);
    showVoiceStatus('Microphone access denied', 'error');
    document.getElementById('voice-note-btn').style.display = 'none';
    return false;
  }
}

function startListening() {
  if (recognition && !isListening) {
    try {
      recognition.start();
    } catch (error) {
      console.error('Error starting speech recognition:', error);
    }
  }
}

function stopListening() {
  isListening = false;
  updateVoiceButtons();
}

async function startRecording() {
  if (!mediaRecorder) {
    const success = await initVoiceRecording();
    if (!success) return;
  }

  if (mediaRecorder.state === 'inactive') {
    audioChunks = [];
    mediaRecorder.start();
    isRecording = true;
    updateVoiceButtons();
    startRecordingTimer();
    showVoiceStatus('Recording... Click again to send', 'recording');
  }
}

function stopRecording() {
  if (mediaRecorder && mediaRecorder.state === 'recording') {
    mediaRecorder.stop();
    isRecording = false;
    updateVoiceButtons();
    stopRecordingTimer();
    showVoiceStatus('Sending voice note...', 'success');
  }
}

function startRecordingTimer() {
  recordingStartTime = Date.now();
  recordingTimer = setInterval(() => {
    const elapsed = Math.floor((Date.now() - recordingStartTime) / 1000);
    const minutes = Math.floor(elapsed / 60);
    const seconds = elapsed % 60;
    document.getElementById('recording-timer').textContent = 
      `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  }, 1000);
}

function stopRecordingTimer() {
  clearInterval(recordingTimer);
  document.getElementById('recording-timer').textContent = '';
}

function updateVoiceButtons() {
  const voiceInputBtn = document.getElementById('voice-input-btn');
  const voiceNoteBtn = document.getElementById('voice-note-btn');

  if (voiceInputBtn) {
    if (isListening) {
      voiceInputBtn.innerHTML = '⏹️';
      voiceInputBtn.classList.add('listening');
    } else {
      voiceInputBtn.innerHTML = '🎤';
      voiceInputBtn.classList.remove('listening');
    }
  }

  if (voiceNoteBtn) {
    if (isRecording) {
      voiceNoteBtn.innerHTML = '⏹️';
      voiceNoteBtn.classList.add('recording');
    } else {
      voiceNoteBtn.innerHTML = '⏺️';
      voiceNoteBtn.classList.remove('recording');
    }
  }
}

function sendVoiceNote(audioBlob) {
  const userData = JSON.parse(localStorage.getItem('nebulaUser'));
  
  const reader = new FileReader();
  reader.onload = function() {
    const audioData = reader.result;
    
    socket.emit('voice note', {
      audio: audioData,
      duration: Math.floor((Date.now() - recordingStartTime) / 1000)
    });
  };
  reader.readAsDataURL(audioBlob);
}

function showVoiceStatus(message, type) {
  const statusElement = document.getElementById('voice-status');
  if (statusElement) {
    statusElement.textContent = message;
    statusElement.className = `voice-status ${type}`;
    
    if (type === 'idle') {
      setTimeout(() => {
        statusElement.textContent = '';
      }, 3000);
    }
  }
}

// ===== CHAT FUNCTIONALITY =====
socket.on('connect', () => {
  mySocketId = socket.id;
  console.log('Connected with ID:', mySocketId);
  
  // Register user automatically
  const userData = JSON.parse(localStorage.getItem('nebulaUser'));
  if (userData) {
    socket.emit('register username', userData);
    
    // Clear the "Start chatting" placeholder
    const messages = document.getElementById('chat-messages');
    if (messages && messages.innerHTML.includes('Start chatting')) {
      messages.innerHTML = '';
    }
    
    // Set group name in header
    document.getElementById('group-name').textContent = `Group: ${userData.group}`;
  }
});

// Handle messages
const form = document.getElementById('form');
const input = document.getElementById('input');
const messages = document.getElementById('chat-messages');

if (form) {
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const msg = input.value.trim();
    if (msg) {
      socket.emit('chat message', { msg: msg });
      input.value = '';
      showVoiceStatus('Message sent!', 'success');
    }
  });
}

// Voice button event listeners
const voiceInputBtn = document.getElementById('voice-input-btn');
const voiceNoteBtn = document.getElementById('voice-note-btn');

if (voiceInputBtn) {
  voiceInputBtn.addEventListener('click', function() {
    if (isListening) {
      recognition.stop();
    } else {
      startListening();
    }
  });
}

if (voiceNoteBtn) {
  voiceNoteBtn.addEventListener('click', function() {
    if (isRecording) {
      stopRecording();
    } else {
      startRecording();
    }
  });
}

// Keyboard shortcuts
document.addEventListener('keydown', function(e) {
  if (e.ctrlKey) {
    if (e.key === 'v') {
      e.preventDefault();
      if (!isListening) {
        startListening();
      }
    } else if (e.key === 'n') {
      e.preventDefault();
      if (!isRecording) {
        startRecording();
      }
    }
  }
});

// Receive text messages
socket.on('chat message', (data) => {
  displayTextMessage(data);
});

// Receive voice notes
socket.on('voice note', (data) => {
  displayVoiceNote(data);
});

function displayTextMessage(data) {
  const isMine = data.senderId === mySocketId;
  
  const messageDiv = document.createElement('div');
  messageDiv.className = `message ${isMine ? 'right' : 'left'}`;
  
  messageDiv.innerHTML = `
    <div class="message-header">
      <img src="${data.avatar}" class="message-avatar" alt="${data.name}">
      <span class="message-sender">${data.name}</span>
    </div>
    <div class="message-content">${data.msg}</div>
  `;
  
  if (messages) {
    messages.appendChild(messageDiv);
    messages.scrollTop = messages.scrollHeight;
  }
}

function displayVoiceNote(data) {
  const isMine = data.senderId === mySocketId;
  const userData = JSON.parse(localStorage.getItem('nebulaUser'));
  const senderName = isMine ? userData.name : data.name;
  const senderAvatar = isMine ? userData.avatar : data.avatar;
  
  const messageDiv = document.createElement('div');
  messageDiv.className = `message ${isMine ? 'right' : 'left'}`;
  
  messageDiv.innerHTML = `
    <div class="message-header">
      <img src="${senderAvatar}" class="message-avatar" alt="${senderName}">
      <span class="message-sender">${senderName}</span>
      <span class="voice-note-label">🎵 Voice Note</span>
    </div>
    <div class="voice-note-content">
      <audio controls class="voice-note-player">
        <source src="${data.audio}" type="audio/wav">
        Your browser does not support the audio element.
      </audio>
      <span class="voice-note-duration">${data.duration}s</span>
    </div>
  `;
  
  if (messages) {
    messages.appendChild(messageDiv);
    messages.scrollTop = messages.scrollHeight;
  }
}

// User list
socket.on('user list', (users) => {
  const userList = document.getElementById('user-list');
  if (userList) {
    userList.innerHTML = '';
    
    users.forEach(user => {
      const li = document.createElement('li');
      li.className = 'user-item';
      li.innerHTML = `
        <img src="${user.avatar}" class="user-avatar" />
        <span class="username">${user.name}</span>
      `;
      userList.appendChild(li);
    });
  }
});

// Leave chat function
function leaveChat() {
  if (confirm('Are you sure you want to leave the chat?')) {
    if (isListening) {
      recognition.stop();
    }
    if (isRecording) {
      stopRecording();
    }
    localStorage.removeItem('nebulaUser');
    window.location.href = 'index.html';
  }
}

// Initialize when page loads
window.addEventListener('load', () => {
  const userData = JSON.parse(localStorage.getItem('nebulaUser'));
  if (!userData && window.location.pathname.endsWith('chat.html')) {
    alert('Please register first!');
    window.location.href = 'index.html';
    return;
  }
  
  // Initialize voice functionality
  initSpeechRecognition();
  showVoiceStatus('Press 🎤 for voice input or ⏺️ for voice note', 'idle');
});
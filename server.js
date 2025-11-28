const express = require('express');
const http = require('http');
const socketIo = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = socketIo(server);

app.use(express.static('public'));

// Store users
const users = {};

io.on('connection', (socket) => {
  console.log('User connected:', socket.id);

  socket.on('register username', ({ name, avatar, group }) => {
    users[socket.id] = { name, avatar, group };
    socket.join(group);

    const userList = Object.values(users).filter(u => u.group === group);
    io.to(group).emit('user list', userList);
    
    console.log(`User ${name} joined group ${group}`);
  });

  // ✅ Voice note handler
  socket.on('voice note', (data) => {
    const user = users[socket.id];
    if (!user) return;

    console.log('Received voice note from:', user.name);
    
    io.to(user.group).emit('voice note', {
      name: user.name,
      avatar: user.avatar,
      audio: data.audio,
      duration: data.duration,
      senderId: socket.id
    });
  });

  socket.on('chat message', (data) => {
    const user = users[socket.id];
    if (!user) return;

    io.to(user.group).emit('chat message', {
      name: user.name,
      avatar: user.avatar,
      msg: data.msg,
      senderId: socket.id
    });
  });

  socket.on('disconnect', () => {
    const user = users[socket.id];
    if (!user) return;

    const group = user.group;
    delete users[socket.id];

    const userList = Object.values(users).filter(u => u.group === group);
    io.to(group).emit('user list', userList);
    
    console.log('User disconnected:', socket.id);
  });
});

server.listen(3000, () => {
  console.log('🚀 NebulaNote server running on http://localhost:3000');
});
const express = require('express');
const app = express();
const port = 3000;
const fs = require('fs').promises;
const DB_FILE = './data.json';

app.use(express.json());

async function readData() {
    try {
        const data = await fs.readFile(DB_FILE, 'utf8');
        return JSON.parse(data);
    } catch (error) {
        console.log("Chưa có dữ liệu hoặc lỗi đọc file, tạo mới...");
        return [];
    }
}

async function saveData(newTodos) {
    try {
        await fs.writeFile(DB_FILE, JSON.stringify(newTodos, null, 2));
        console.log("Đã lưu dữ liệu thành công vào file!");
    } catch (error) {
        console.error("Lỗi khi lưu file:", error);
    }
}

let todos=[
    { id: "1", title: "Học code Backend", completed: false },
    { id : "2", title: "Nộp bài tập đúng hạn", completed: true }
];

app.get('/api/v1/todos', async(req, res) => {
    console.log("Khách hàng vừa yêu cầu lấy danh sách todo!");
    res.json(todos);
});

app.post('/api/v1/todos', async(req, res) => {
    const { title } = req.body;

    if (!title || title.trim().length == 0) {
        return res.status(400).json({
            success: false,
            message: 'Tiêu đề không được để trống!'
        });
    }
    const newTodo = {
        id: Date.now().toString(),
        title: title.trim(),
        completed: false,
        createdAt: new Date().toISOString()
    };

    todos.push(newTodo);
    await saveData(todos);
    res.status(201).json(newTodo);
});

app.put('/api/v1/todos/:id', async(req, res) => {
    const { id } = req.params;
    const { title, completed } = req.body; 

    const todoIndex = todos.findIndex(todo => todo.id == id);

    if (todoIndex === -1) {
        return res.status(404).json({message: "Không tìm thấy công việc này."});
    }

    todos[todoIndex].title = title || todos[todoIndex].title;

    if (completed !== undefined) {
        todos[todoIndex].completed = completed;
    }
await saveData(todos);
    res.json(todos[todoIndex]);
});

app.delete('/api/v1/todos/:id', async(req, res) => {
    const { id } = req.params;
    const todoIndex = todos.findIndex(todo => todo.id == id);

    if(todoIndex === -1) {
        return res.status(404).json({message: "Không tìm thấy dữ liệu bạn yêu cầu để xóa."});
    }
    
    todos.splice(todoIndex,1);
    await saveData(todos);
    res.json({message: "Đã xóa todo thành công.", id: id});
});

app.listen(port, async() => {
    console.log(`Server đang chạy tại địa chỉ: http://localhost:${port}`);
    todos = await readData();
    console.log("Dữ liệu đã được tải từ file.");
});


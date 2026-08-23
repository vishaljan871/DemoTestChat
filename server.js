const WebSocket = require("ws");

const PORT = process.env.PORT || 8080;

const users = {
    user1: {
        password: "password",
        socket: null
    },
    user2: {
        password: "password",
        socket: null
    }
};

const wss = new WebSocket.Server({
    port: PORT
});

console.log(`TwoChat server running on port ${PORT}`);

function send(socket, data) {
    if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify(data));
    }
}

function sendToUser(username, data) {
    const user = users[username];

    if (user && user.socket) {
        send(user.socket, data);
    }
}

wss.on("connection", (socket) => {

    console.log("New connection");

    let currentUser = null;

    send(socket, {
        type: "connected"
    });

    socket.on("message", (raw) => {

        let data;

        try {
            data = JSON.parse(raw.toString());
        } catch {
            send(socket, {
                type: "error",
                message: "Invalid data"
            });

            return;
        }

        // LOGIN
        if (data.type === "login") {

            const username = data.username;
            const password = data.password;

            if (!users[username]) {
                send(socket, {
                    type: "login_failed",
                    message: "Invalid username or password"
                });

                return;
            }

            if (users[username].password !== password) {
                send(socket, {
                    type: "login_failed",
                    message: "Invalid username or password"
                });

                return;
            }

            // Already logged in somewhere else
            if (
                users[username].socket &&
                users[username].socket !== socket
            ) {
                send(socket, {
                    type: "login_failed",
                    message: "This user is already connected"
                });

                return;
            }

            currentUser = username;
            users[username].socket = socket;

            send(socket, {
                type: "login_success",
                username: username
            });

            const otherUser =
                username === "user1" ? "user2" : "user1";

            send(socket, {
                type: "status",
                user: otherUser,
                online:
                    users[otherUser].socket !== null &&
                    users[otherUser].socket.readyState === WebSocket.OPEN
            });

            sendToUser(otherUser, {
                type: "status",
                user: username,
                online: true
            });

            console.log(`${username} logged in`);

            return;
        }

        // MESSAGE
        if (data.type === "message") {

            if (!currentUser) {
                send(socket, {
                    type: "error",
                    message: "You are not logged in"
                });

                return;
            }

            const text =
                typeof data.text === "string"
                    ? data.text.trim()
                    : "";

            if (!text) {
                return;
            }

            const otherUser =
                currentUser === "user1"
                    ? "user2"
                    : "user1";

            sendToUser(otherUser, {
                type: "message",
                sender: currentUser,
                text: text,
                timestamp: Date.now()
            });

            // Echo message back to sender
            send(socket, {
                type: "message",
                sender: currentUser,
                text: text,
                timestamp: Date.now()
            });

            return;
        }
    });

    socket.on("close", () => {

        if (!currentUser) {
            return;
        }

        if (users[currentUser].socket === socket) {
            users[currentUser].socket = null;
        }

        const otherUser =
            currentUser === "user1"
                ? "user2"
                : "user1";

        sendToUser(otherUser, {
            type: "status",
            user: currentUser,
            online: false
        });

        console.log(`${currentUser} disconnected`);
    });

    socket.on("error", (error) => {
        console.log("Socket error:", error.message);
    });
});

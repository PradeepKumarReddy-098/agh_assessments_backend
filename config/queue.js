const { Queue } = require("bullmq");
//
const myQueue = new Queue("submit-code", {
  connection: {
    host: "89.116.32.166",
    // host: "127.0.0.1",
    port: 6379,
    username: "default",
    password: "Dhoni82202",
  },
});
module.exports = myQueue;

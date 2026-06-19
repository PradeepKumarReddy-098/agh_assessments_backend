const nodemailer = require("nodemailer");
const mailSender = async (email, title, body) => {
  const senderMailAddress = process.env.MAIL_ADDRESS;
  try {
    let transporter = nodemailer.createTransport({
      host: process.env.MAIL_HOST,
      auth: {
        user: process.env.MAIL_USER,
        pass: process.env.MAIL_PASS,
      },
      port: 587,
    });
    const info = await transporter.sendMail({
      from: `"Aptitude Guru Hem" <${senderMailAddress}>`,
      to: email,
      subject: `${title}`,
      html: `${body}`,
    });
    console.log("Mail Send");
    return info;
  } catch (e) {
    console.log("Error while sending mail", e);
  }
};
module.exports = mailSender;

// require("dotenv").config();
// const { SESClient, SendEmailCommand } = require("@aws-sdk/client-ses");

// const mailSender = async (toEmail, title, htmlBody, textBody) => {
//     try {
//         const region = process.env.AWS_REGION || "ap-south-1"; // change to your actual SES region
//         const accessKeyId = process.env.AWS_ACCESS_KEY_ID;
//         const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY;
//         const sender = process.env.SENDER_EMAIL;

//         if (!region || !accessKeyId || !secretAccessKey || !sender) {
//             throw new Error(
//                 "Missing required AWS SES environment variables: AWS_REGION, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, SENDER_EMAIL",
//             );
//         }

//         const sesClient = new SESClient({
//             region,
//             credentials: {
//                 accessKeyId: accessKeyId.trim(), // trims accidental spaces/newlines
//                 secretAccessKey: secretAccessKey.trim(),
//             },
//         });

//         const params = {
//             Destination: {
//                 ToAddresses: Array.isArray(toEmail) ? toEmail : [toEmail],
//             },
//             Message: {
//                 Body: {
//                     Html: { Charset: "UTF-8", Data: htmlBody || "" },
//                     Text: {
//                         Charset: "UTF-8",
//                         Data:
//                             textBody || (htmlBody ? htmlBody.replace(/<[^>]+>/g, "") : ""),
//                     },
//                 },
//                 Subject: { Charset: "UTF-8", Data: title || "(no subject)" },
//             },
//             Source: sender, // must be verified in SES
//         };
//         const command = new SendEmailCommand(params);
//         const response = await sesClient.send(command);
//         console.log("SES send success:", response.MessageId);
//         return response;
//     } catch (err) {
//         // console.error("Error while sending mail via SES:", err);
//         throw err;
//     }
// };

module.exports = mailSender;

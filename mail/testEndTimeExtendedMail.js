const testEndTimeExtendedMail = ({ testName, enddate, endtime }) => {
    return `
<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<title>Test Time Extended</title>
<style>
  body {
    background-color: #f4f6f8;
    font-family: Arial, sans-serif;
    margin: 0;
    padding: 0;
  }

  .container {
    max-width: 600px;
    margin: 40px auto;
    background: #ffffff;
    padding: 30px;
    border-radius: 8px;
    text-align: center;
  }

  .logo {
    max-width: 180px;
    margin-bottom: 20px;
  }

  .title {
    font-size: 22px;
    font-weight: bold;
    color: #222;
    margin-bottom: 15px;
  }

  .body {
    font-size: 16px;
    color: #444;
    line-height: 1.6;
  }

  .schedule-box {
    background: #f0fdf4;
    border: 1px solid #bbf7d0;
    padding: 15px;
    border-radius: 6px;
    margin: 20px 0;
    font-size: 15px;
  }

  .highlight {
    font-weight: bold;
    color: #000;
  }

  .footer {
    font-size: 14px;
    color: #777;
    margin-top: 25px;
  }

  .footer a {
    color: #2563eb;
    text-decoration: none;
  }
</style>
</head>

<body>

<div class="container">

  <img class="logo"
  src="https://res.cloudinary.com/dotsjvnys/image/upload/v1727599001/agh-logo_gfseoz.png"
  alt="Aptitude Guru Hemchandar Logo"/>

  <div class="title">⏰ Test Deadline Extended</div>

  <div class="body">
    <p>Dear Student,</p>

    <p>
      Good news! The deadline for the test <span class="highlight">${testName}</span> has been extended.
      You still have time to complete the test — please make sure to attempt it before the new deadline.
    </p>

    <div class="schedule-box">
      <p><span class="highlight">New End Date:</span> ${enddate}</p>
      <p><span class="highlight">New End Time:</span> ${endtime}</p>
    </div>

    <p>
      Please ensure you have a stable internet connection and complete the test before the new deadline.
    </p>
  </div>

  <div class="footer">
    If you have any questions or need assistance, feel free to contact us at
    <a href="mailto:aptitudeguruhemchandar@gmail.com">
      aptitudeguruhemchandar@gmail.com
    </a>.
  </div>

</div>

</body>
</html>
`;
};

module.exports = testEndTimeExtendedMail;

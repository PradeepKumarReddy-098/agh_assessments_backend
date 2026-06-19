const testScheduledMail = ({ startdate, enddate, starttime, endtime, title = "📅 Your Test Has Been Scheduled" }) => {
    return `
<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<title>Test Schedule Notification</title>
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
    background: #f8fafc;
    border: 1px solid #e5e7eb;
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

  <div class="title">${title}</div>

  <div class="body">
    <p>Dear Student,</p>

    <p>
      Your test has been successfully scheduled. Please make sure to attempt the test within the scheduled time mentioned below..
    </p>

    <div class="schedule-box">
      <p><span class="highlight">Start Date:</span> ${startdate}</p>
      <p><span class="highlight">End Date:</span> ${enddate}</p>
      <p><span class="highlight">Available Time:</span> ${starttime} - ${endtime}</p>
    </div>

    <p>
      Please ensure you have a stable internet connection and attempt the test before the deadline.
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

module.exports = testScheduledMail;

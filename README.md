# VidyaSetu enquiry inbox

Run the site with Node.js 24 or newer. In PowerShell, from the project folder:

    $env:ENQUIRY_ADMIN_PASSWORD = Read-Host 'Enter an inbox password (at least 16 characters)' -MaskInput
    node server.js

- Homepage: http://127.0.0.1:8000/
- Enquiry form: http://127.0.0.1:8000/contact.html
- Owner inbox: http://127.0.0.1:8000/enquiries
- Sign in as **admin** with the password you set above.

**Submit enquiry** saves to SQLite and returns a reference number. WhatsApp and email send separately. The database is stored in the private folder by default. Set ENQUIRY_DATA_DIR to a persistent directory for deployment and include it in backups.

For public use, deploy the Node server behind an HTTPS reverse proxy and configure rate limits for the enquiry and sign-in routes. Static hosting and opening index.html as a file cannot save enquiries to the inbox.

import { Resend } from 'resend';

type ContactRequest = {
  method?: string;
  body?: Partial<Record<'name' | 'email' | 'message', unknown>> | null;
};

type ContactResponse = {
  status(code: number): ContactResponse;
  json(body: object): void;
};

/** Submitted values land in an HTML email body, so they must not carry markup. */
const escapeHtml = (value: string) =>
  String(value).replace(
    /[&<>"']/g,
    (char) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] as string,
  );

export default async function handler(req: ContactRequest, res: ContactResponse) {
  // Only allow POST requests
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const body = req.body;
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const email = typeof body?.email === 'string' ? body.email.trim() : '';
    const message = typeof body?.message === 'string' ? body.message.trim() : '';

    if (!name || !email || !message) {
      return res.status(400).json({ error: 'All fields are required' });
    }

    // Email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ error: 'Invalid email address' });
    }

    const safe = {
      name: escapeHtml(name),
      email: escapeHtml(email),
      message: escapeHtml(message),
    };

    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
      console.error('RESEND_API_KEY is missing');
      return res.status(503).json({ error: 'Email delivery is unavailable' });
    }

    const resend = new Resend(apiKey);
    const { data, error } = await resend.emails.send({
      from: process.env.RESEND_FROM_EMAIL || 'Portfolio Contact <onboarding@resend.dev>',
      to: ['itamar.fullstack@gmail.com'],
      replyTo: email,
      subject: 'New portfolio contact form submission',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #2563eb;">New Contact Form Submission</h2>
          <div style="background-color: #f3f4f6; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <p style="margin: 10px 0;"><strong>Name:</strong> ${safe.name}</p>
            <p style="margin: 10px 0;"><strong>Email:</strong> ${safe.email}</p>
            <p style="margin: 10px 0;"><strong>Message:</strong></p>
            <p style="margin: 10px 0; white-space: pre-wrap;">${safe.message}</p>
          </div>
          <p style="color: #6b7280; font-size: 14px;">This message was sent from your portfolio contact form.</p>
        </div>
      `,
      text: `New Contact Form Submission\n\nName: ${name}\nEmail: ${email}\n\nMessage:\n${message}`,
    });

    if (error || !data?.id) {
      console.error('Resend did not accept the message:', error?.name ?? 'missing message ID');
      return res.status(502).json({ error: 'Failed to send email' });
    }

    return res.status(200).json({ success: true, id: data.id });
  } catch (error) {
    console.error('Contact form delivery failed:', error instanceof Error ? error.name : 'Unknown error');
    return res.status(500).json({ error: 'Failed to send email' });
  }
}


import { Env } from '../types';

/**
 * إرسال رسالة واتساب.
 * TODO: اربطها بمزوّد (WhatsApp Cloud API أو غيره). الإرجاع true عند النجاح.
 * تُستدعى فقط خارج بيئة التطوير.
 */
export async function sendWhatsApp(env: Env, phone: string, message: string): Promise<boolean> {
  void env; void phone; void message;
  console.error('[whatsapp] لم يُربط مزوّد الواتساب بعد — لم تُرسل الرسالة');
  return false;
}

export const isDev = (env: Env) => env.APP_ENV === 'development';

/** يوصل رمز الدخول: في التطوير يطبعه في السجل، وفي الإنتاج عبر الواتساب */
export async function deliverOtp(env: Env, phone: string, code: string): Promise<boolean> {
  const msg = `رمز الدخول إلى منصة سلطان التعليمية: ${code}\nصالح لمدة 5 دقائق. لا تشاركه مع أحد.`;
  if (isDev(env)) {
    console.log(`[DEV OTP] phone=${phone} code=${code}`);
    return true;
  }
  return sendWhatsApp(env, '965' + phone, msg);
}

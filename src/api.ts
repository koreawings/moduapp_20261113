export class ApiError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 0, code = 'NETWORK_ERROR') {
    super(message); this.name = 'ApiError'; this.status = status; this.code = code;
  }
}

export async function api<T>(path: string, options: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method: options.method ?? 'GET', credentials: 'same-origin', cache: 'no-store',
      headers: options.body === undefined ? { Accept: 'application/json' } : { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: options.body === undefined ? undefined : JSON.stringify(options.body), signal: options.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ApiError('서버에 연결할 수 없습니다. 연결을 확인한 후 다시 시도해 주세요.');
  }
  const data = await response.json().catch(() => null);
  if (options.signal?.aborted) throw new DOMException('The request was cancelled.', 'AbortError');
  if (!response.ok) throw new ApiError(data?.error ?? `Request failed (${response.status})`, response.status, data?.code ?? 'REQUEST_FAILED');
  if (data === null) throw new ApiError('The server returned an invalid response.', response.status, 'INVALID_RESPONSE');
  return data as T;
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    const lang = typeof document !== 'undefined' ? document.documentElement.lang : 'ko';
    const locale = lang === 'en' ? 1 : lang === 'zh-TW' ? 2 : 0;
    const messages: Record<string, readonly string[]> = {
      login_required: ['로그인 후 이용해 주세요.', 'Please sign in to continue.', '請先登入。'],
      invalid_credentials: ['아이디와 비밀번호를 확인해 주세요.', 'Check your username and password.', '請確認帳號與密碼。'],
      account_suspended: ['이 계정의 이용이 제한되었습니다.', 'This account is restricted.', '此帳號已受到限制。'],
      username_taken: ['이미 사용 중인 아이디입니다.', 'This username is already taken.', '此帳號名稱已被使用。'],
      invalid_input: ['입력 내용을 확인해 주세요.', 'Please check the information you entered.', '請確認輸入內容。'],
      not_found: ['내용을 찾을 수 없습니다.', 'This content is unavailable.', '無法查看此內容。'],
      forbidden: ['이 작업을 할 수 없습니다.', 'You do not have access to this action.', '您沒有執行此操作的權限。'],
      membership_required: ['채팅방에 참여해 주세요.', 'Join the room to continue.', '請先加入聊天室。'],
      room_locked: ['지금은 이 방에 메시지를 보낼 수 없습니다.', 'Messages cannot be sent to this room right now.', '目前無法在此聊天室傳送訊息。'],
      rate_limited: ['잠시 후 다시 시도해 주세요.', 'Please wait a moment and try again.', '請稍後再試。'],
      translation_limit: ['잠시 후 다시 번역해 주세요.', 'Please try translating again later.', '請稍後再試翻譯。'],
      translation_unavailable: ['번역을 잠시 사용할 수 없습니다.', 'Translation is temporarily unavailable.', '翻譯暫時無法使用。'],
      NETWORK_ERROR: ['연결을 확인하고 다시 시도해 주세요.', 'Check your connection and try again.', '請確認連線後再試。'],
      blocked_author: ['차단한 회원의 콘텐츠입니다.', 'This content is from a blocked member.', '這是已封鎖成員的內容。'],
      invalid_origin: ['페이지를 새로고침한 뒤 다시 시도해 주세요.', 'Refresh the page and try again.', '請重新整理頁面後再試。'],
    };
    if (messages[error.code]) return messages[error.code][locale];
    if (locale === 0) return error.message;
    if (error.status === 409) return locale === 1 ? 'This has changed. Refresh and try again.' : '內容已變更，請重新整理後再試。';
    if (error.status === 401) return messages.login_required[locale];
    if (error.status === 403) return messages.forbidden[locale];
    if (error.status === 404) return messages.not_found[locale];
    if (error.status === 429) return messages.rate_limited[locale];
    return locale === 1 ? 'Unable to complete this request. Please try again.' : '無法完成此操作，請再試一次。';
  }
  return error instanceof Error ? error.message : '요청을 완료하지 못했습니다.';
}

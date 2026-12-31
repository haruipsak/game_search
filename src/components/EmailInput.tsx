"use client";

import { useId, useState } from "react";

/** 자주 쓰는 메일 주소. 앞에 있는 것부터 보여준다 */
const DOMAINS = ["naver.com", "gmail.com", "daum.net", "hanmail.net", "kakao.com", "nate.com", "outlook.com", "icloud.com"];

/** 입력한 내용에 이어 붙일 만한 주소들. @ 를 치기 전에는 자주 쓰는 것만, 친 뒤에는 이어 친 글자에 맞는 것만 */
function suggest(value: string): string[] {
  const at = value.indexOf("@");
  const local = at < 0 ? value : value.slice(0, at);
  if (!local || /\s/.test(value)) return [];
  if (at < 0) return DOMAINS.slice(0, 5).map((d) => `${local}@${d}`);
  const typed = value.slice(at + 1).toLowerCase();
  return DOMAINS.filter((d) => d.startsWith(typed) && d !== typed).map((d) => `${local}@${d}`);
}

/**
 * 자주 쓰는 메일 주소를 골라 넣을 수 있는 이메일 입력칸.
 * 브라우저가 저장된 아이디·비밀번호를 띄우지 않도록 type="email" 과 이름에 email 을 쓰지 않는다.
 * 비밀번호 칸과 같은 화면에 두면 로그인 창으로 보고 다시 띄우므로 따로 둬야 한다
 */
export default function EmailInput({
  value,
  onChange,
  label,
  autoFocus,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  autoFocus?: boolean;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const options = open ? suggest(value) : [];

  function pick(address: string) {
    onChange(address);
    setOpen(false);
    setActive(-1);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (options.length === 0 || e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((n) => (n < 0 ? (step > 0 ? 0 : options.length - 1) : (n + step + options.length) % options.length));
    } else if (e.key === "Enter" && active >= 0) {
      e.preventDefault(); // 고르기만 하고 제출하지 않는다
      pick(options[active]);
    } else if (e.key === "Escape") {
      setOpen(false);
      setActive(-1);
    }
  }

  return (
    <div className="relative">
      <input
        type="text"
        inputMode="email"
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        // 비밀번호 관리 확장 프로그램이 아이디 칸으로 보지 않게
        data-1p-ignore
        data-lpignore="true"
        data-bwignore
        required
        autoFocus={autoFocus}
        maxLength={254}
        pattern="[^@\s]+@[^@\s]+\.[^@\s]+"
        title="이메일 주소 전체를 입력해 주세요. 예: name@naver.com"
        placeholder={label}
        aria-label={label}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={options.length > 0}
        aria-controls={`${id}-list`}
        aria-activedescendant={active >= 0 && options.length > 0 ? `${id}-${active}` : undefined}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onKeyDown={onKeyDown}
        onBlur={() => setOpen(false)}
        className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2"
      />
      <ul
        id={`${id}-list`}
        role="listbox"
        aria-label="자주 쓰는 메일 주소"
        hidden={options.length === 0}
        className="absolute inset-x-0 top-full z-10 mt-1 overflow-hidden rounded-lg border border-zinc-700 bg-zinc-900 shadow-lg"
      >
        {options.map((o, i) => (
          <li
            key={o}
            id={`${id}-${i}`}
            role="option"
            aria-selected={i === active}
            onMouseDown={(e) => e.preventDefault()} // 누르는 동안 입력칸 초점이 빠져 목록이 닫히지 않게
            onClick={() => pick(o)}
            className={`cursor-pointer truncate px-3 py-2 text-sm hover:bg-zinc-800 ${i === active ? "bg-zinc-800" : ""}`}
          >
            {o}
          </li>
        ))}
      </ul>
    </div>
  );
}

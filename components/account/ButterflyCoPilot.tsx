export default function ButterflyCoPilot() {
  return (
    <span
      aria-hidden="true"
      className="relative grid h-16 w-16 shrink-0 place-items-center"
    >
      <svg viewBox="0 0 80 80" className="account-butterfly-float relative z-10 h-16 w-16">
        <defs>
          <linearGradient id="account-butterfly-gold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#E8D29F" />
            <stop offset="1" stopColor="#C8A96E" />
          </linearGradient>
          <linearGradient id="account-butterfly-green" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#C6DEC9" />
            <stop offset="1" stopColor="#78A989" />
          </linearGradient>
        </defs>
        <g transform="translate(40 40)">
          <g className="account-butterfly-wing">
            <path
              d="M-2 -2 C-10 -25 -31 -29 -35 -13 C-39 1 -23 8 -4 3 Z"
              fill="url(#account-butterfly-gold)"
              stroke="#A9874E"
              strokeOpacity=".35"
              strokeWidth=".8"
            />
            <path
              d="M-3 3 C-20 0 -31 10 -24 23 C-17 33 -6 25 -1 7 Z"
              fill="url(#account-butterfly-green)"
              stroke="#477857"
              strokeOpacity=".35"
              strokeWidth=".8"
            />
            <path d="M-4 2 C-13 -9 -23 -14 -31 -14 M-4 4 C-13 9 -19 15 -21 22" fill="none" stroke="white" strokeOpacity=".72" strokeWidth="1" />
            <circle cx="-25" cy="-12" r="1.7" fill="white" fillOpacity=".85" />
            <circle cx="-18" cy="19" r="1.5" fill="#F7E7BE" />
          </g>
          <g transform="scale(-1 1)">
            <g className="account-butterfly-wing account-butterfly-wing-right">
              <path
                d="M-2 -2 C-10 -25 -31 -29 -35 -13 C-39 1 -23 8 -4 3 Z"
                fill="url(#account-butterfly-gold)"
                stroke="#A9874E"
                strokeOpacity=".35"
                strokeWidth=".8"
              />
              <path
                d="M-3 3 C-20 0 -31 10 -24 23 C-17 33 -6 25 -1 7 Z"
                fill="url(#account-butterfly-green)"
                stroke="#477857"
                strokeOpacity=".35"
                strokeWidth=".8"
              />
              <path d="M-4 2 C-13 -9 -23 -14 -31 -14 M-4 4 C-13 9 -19 15 -21 22" fill="none" stroke="white" strokeOpacity=".72" strokeWidth="1" />
              <circle cx="-25" cy="-12" r="1.7" fill="white" fillOpacity=".85" />
              <circle cx="-18" cy="19" r="1.5" fill="#F7E7BE" />
            </g>
          </g>
          <path d="M0 -4 C-2 0 -2 5 0 10" fill="none" stroke="#1A4731" strokeLinecap="round" strokeWidth="2" />
          <path d="M-1 -4 C-3 -9 -7 -11 -10 -12 M1 -4 C3 -9 7 -11 10 -12" fill="none" stroke="#1A4731" strokeLinecap="round" strokeWidth="1.1" />
        </g>
      </svg>
    </span>
  )
}

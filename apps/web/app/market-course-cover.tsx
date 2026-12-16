"use client";

import Image from "next/image";
import { useState } from "react";

export function MarketCourseCover({ source }: { source?: string }) {
  const [unavailable, setUnavailable] = useState<string>();
  const shown = source && unavailable !== source;
  return (
    <div className="market-course-cover" aria-hidden="true">
      <Image
        className="market-course-cover-brand"
        src="/ledger/logo-mark.svg"
        width={70}
        height={70}
        alt=""
      />
      {shown && (
        <Image
          className="market-course-cover-image"
          src={source}
          width={480}
          height={270}
          alt=""
          unoptimized
          onError={() => setUnavailable(source)}
          onLoad={({ currentTarget }) => {
            if (
              currentTarget.naturalWidth < 16 ||
              currentTarget.naturalHeight < 16
            )
              setUnavailable(source);
          }}
        />
      )}
    </div>
  );
}

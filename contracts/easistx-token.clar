;; ============================================================================
;; EasiSTX Governance Token (SIP-010 Fungible Token)
;; ============================================================================
;; Protocol governance token for the EasiSTX micro-lending platform.
;; Implements the SIP-010 fungible token standard with owner-controlled minting.
;; ============================================================================

;; ---------------------------------------------------------------------------
;; SIP-010 Trait
;; ---------------------------------------------------------------------------
;; Inline trait definition so the contract is self-contained.

(define-trait sip-010-trait
  (
    (transfer (uint principal principal (optional (buff 34))) (response bool uint))
    (get-name () (response (string-ascii 32) uint))
    (get-symbol () (response (string-ascii 32) uint))
    (get-decimals () (response uint uint))
    (get-balance (principal) (response uint uint))
    (get-total-supply () (response uint uint))
    (get-token-uri () (response (optional (string-utf8 256)) uint))
  )
)

;; ---------------------------------------------------------------------------
;; Constants
;; ---------------------------------------------------------------------------

(define-constant CONTRACT-OWNER tx-sender)
(define-constant TOKEN-NAME "EasiSTX Token")
(define-constant TOKEN-SYMBOL "ESTX")
(define-constant TOKEN-DECIMALS u6)
(define-constant MAX-SUPPLY u1000000000000000) ;; 1 billion tokens (with 6 decimals)

;; Error codes
(define-constant ERR-NOT-AUTHORIZED (err u2000))
(define-constant ERR-INSUFFICIENT-BALANCE (err u2001))
(define-constant ERR-INVALID-AMOUNT (err u2002))
(define-constant ERR-MAX-SUPPLY-REACHED (err u2003))
(define-constant ERR-SENDER-IS-RECIPIENT (err u2004))

;; ---------------------------------------------------------------------------
;; Fungible Token Definition
;; ---------------------------------------------------------------------------

(define-fungible-token easistx-token)

;; ---------------------------------------------------------------------------
;; Data Variables
;; ---------------------------------------------------------------------------

(define-data-var token-uri (optional (string-utf8 256)) (some u"https://easistx.io/token-metadata.json"))

;; ---------------------------------------------------------------------------
;; Private Helpers
;; ---------------------------------------------------------------------------

(define-private (is-owner)
  (is-eq tx-sender CONTRACT-OWNER)
)

;; ---------------------------------------------------------------------------
;; SIP-010 Public Functions
;; ---------------------------------------------------------------------------

;; Transfer tokens between principals
(define-public (transfer (amount uint) (sender principal) (recipient principal) (memo (optional (buff 34))))
  (begin
    (asserts! (is-eq tx-sender sender) ERR-NOT-AUTHORIZED)
    (asserts! (> amount u0) ERR-INVALID-AMOUNT)
    (asserts! (not (is-eq sender recipient)) ERR-SENDER-IS-RECIPIENT)

    (try! (ft-transfer? easistx-token amount sender recipient))

    ;; Print memo if provided
    (match memo
      m (print m)
      true
    )

    (ok true)
  )
)

;; ---------------------------------------------------------------------------
;; SIP-010 Read-Only Functions
;; ---------------------------------------------------------------------------

(define-read-only (get-name)
  (ok TOKEN-NAME)
)

(define-read-only (get-symbol)
  (ok TOKEN-SYMBOL)
)

(define-read-only (get-decimals)
  (ok TOKEN-DECIMALS)
)

(define-read-only (get-balance (account principal))
  (ok (ft-get-balance easistx-token account))
)

(define-read-only (get-total-supply)
  (ok (ft-get-supply easistx-token))
)

(define-read-only (get-token-uri)
  (ok (var-get token-uri))
)

;; ---------------------------------------------------------------------------
;; Owner-Only Administrative Functions
;; ---------------------------------------------------------------------------

;; Mint new tokens to a recipient (owner only)
(define-public (mint (amount uint) (recipient principal))
  (begin
    (asserts! (is-owner) ERR-NOT-AUTHORIZED)
    (asserts! (> amount u0) ERR-INVALID-AMOUNT)
    (asserts! (<= (+ (ft-get-supply easistx-token) amount) MAX-SUPPLY)
              ERR-MAX-SUPPLY-REACHED)

    (ft-mint? easistx-token amount recipient)
  )
)

;; Burn tokens from the caller's balance
(define-public (burn (amount uint))
  (begin
    (asserts! (> amount u0) ERR-INVALID-AMOUNT)

    (ft-burn? easistx-token amount tx-sender)
  )
)

;; Update the token metadata URI (owner only)
(define-public (set-token-uri (new-uri (optional (string-utf8 256))))
  (begin
    (asserts! (is-owner) ERR-NOT-AUTHORIZED)
    (var-set token-uri new-uri)
    (ok true)
  )
)

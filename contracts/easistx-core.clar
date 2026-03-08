;; ============================================================================
;; EasiSTX Core Lending Contract
;; ============================================================================
;; Micro-lending protocol on Stacks. Users deposit STX as collateral, borrow
;; against it at a 3:1 ratio, and repay with 5% APY interest.
;; ============================================================================

;; ---------------------------------------------------------------------------
;; Constants
;; ---------------------------------------------------------------------------

(define-constant CONTRACT-OWNER tx-sender)

;; Protocol parameters (in microSTX unless noted)
(define-constant COLLATERAL-RATIO u3)            ;; 3:1 collateral-to-loan
(define-constant INTEREST-RATE-BPS u500)         ;; 5% APY in basis points
(define-constant BPS-DENOMINATOR u10000)         ;; basis-point denominator
(define-constant BLOCKS-PER-YEAR u52560)         ;; ~10 min blocks
(define-constant MIN-LOAN-AMOUNT u20000)         ;; 0.02 STX  (20 000 µSTX)
(define-constant MIN-STAKE-AMOUNT u20000)        ;; 0.02 STX
(define-constant MAX-LOANS-PER-USER u10)         ;; cap open loans per user

;; Error codes
(define-constant ERR-NOT-AUTHORIZED (err u1000))
(define-constant ERR-CONTRACT-PAUSED (err u1001))
(define-constant ERR-INSUFFICIENT-STAKE (err u1002))
(define-constant ERR-INSUFFICIENT-BALANCE (err u1003))
(define-constant ERR-BELOW-MINIMUM (err u1004))
(define-constant ERR-LOAN-NOT-FOUND (err u1005))
(define-constant ERR-LOAN-NOT-ACTIVE (err u1006))
(define-constant ERR-ALREADY-REPAID (err u1007))
(define-constant ERR-LOAN-NOT-OVERDUE (err u1008))
(define-constant ERR-MAX-LOANS-REACHED (err u1009))
(define-constant ERR-INVALID-AMOUNT (err u1010))
(define-constant ERR-TRANSFER-FAILED (err u1011))
(define-constant ERR-OVERPAYMENT (err u1012))

;; Loan status codes
(define-constant STATUS-ACTIVE u1)
(define-constant STATUS-REPAID u2)
(define-constant STATUS-LIQUIDATED u3)

;; ---------------------------------------------------------------------------
;; Data Variables
;; ---------------------------------------------------------------------------

(define-data-var is-paused bool false)
(define-data-var next-loan-id uint u1)
(define-data-var total-staked uint u0)
(define-data-var total-loans-issued uint u0)
(define-data-var total-active-loans uint u0)

;; ---------------------------------------------------------------------------
;; Data Maps
;; ---------------------------------------------------------------------------

;; Tracks each user's collateral balances
(define-map user-stake
  principal
  {
    total-stake: uint,
    available-stake: uint
  }
)

;; Full details for every loan ever created
(define-map loan-data
  uint
  {
    borrower: principal,
    principal-amount: uint,
    remaining-balance: uint,
    stake-locked: uint,
    interest-rate: uint,
    borrow-block: uint,
    maturity-block: uint,
    status: uint
  }
)

;; List of loan IDs belonging to each user (max MAX-LOANS-PER-USER)
(define-map user-loans
  principal
  (list 10 uint)
)

;; ---------------------------------------------------------------------------
;; Private helpers
;; ---------------------------------------------------------------------------

(define-private (is-owner)
  (is-eq tx-sender CONTRACT-OWNER)
)

(define-private (is-active)
  (not (var-get is-paused))
)

;; Calculate accrued interest for a loan based on elapsed blocks.
;; interest = principal * rate * elapsed / (BPS_DENOM * BLOCKS_PER_YEAR)
(define-private (calculate-interest (principal-amount uint) (rate uint) (elapsed uint))
  (/ (* (* principal-amount rate) elapsed)
     (* BPS-DENOMINATOR BLOCKS-PER-YEAR))
)

;; ---------------------------------------------------------------------------
;; Public functions
;; ---------------------------------------------------------------------------

;; Deposit STX as collateral
(define-public (deposit-stake (amount uint))
  (begin
    (asserts! (is-active) ERR-CONTRACT-PAUSED)
    (asserts! (>= amount MIN-STAKE-AMOUNT) ERR-BELOW-MINIMUM)
    (asserts! (> amount u0) ERR-INVALID-AMOUNT)

    ;; Transfer STX from caller to this contract
    (try! (stx-transfer? amount tx-sender (as-contract tx-sender)))

    ;; Update user stake record
    (let
      (
        (current-stake (default-to { total-stake: u0, available-stake: u0 }
                         (map-get? user-stake tx-sender)))
      )
      (map-set user-stake tx-sender
        {
          total-stake: (+ (get total-stake current-stake) amount),
          available-stake: (+ (get available-stake current-stake) amount)
        }
      )
    )

    ;; Update protocol totals
    (var-set total-staked (+ (var-get total-staked) amount))

    (ok amount)
  )
)

;; Borrow STX against deposited collateral at COLLATERAL-RATIO
(define-public (borrow-stx (amount uint))
  (begin
    (asserts! (is-active) ERR-CONTRACT-PAUSED)
    (asserts! (>= amount MIN-LOAN-AMOUNT) ERR-BELOW-MINIMUM)
    (asserts! (> amount u0) ERR-INVALID-AMOUNT)

    (let
      (
        (caller tx-sender)
        (required-collateral (* amount COLLATERAL-RATIO))
        (current-stake (default-to { total-stake: u0, available-stake: u0 }
                         (map-get? user-stake tx-sender)))
        (available (get available-stake current-stake))
        (loan-id (var-get next-loan-id))
        (current-user-loans (default-to (list) (map-get? user-loans tx-sender)))
      )
      ;; Validate collateral sufficiency
      (asserts! (>= available required-collateral) ERR-INSUFFICIENT-STAKE)

      ;; Validate max loans cap
      (asserts! (< (len current-user-loans) MAX-LOANS-PER-USER) ERR-MAX-LOANS-REACHED)

      ;; Lock collateral
      (map-set user-stake tx-sender
        {
          total-stake: (get total-stake current-stake),
          available-stake: (- available required-collateral)
        }
      )

      ;; Create loan record
      (map-set loan-data loan-id
        {
          borrower: tx-sender,
          principal-amount: amount,
          remaining-balance: amount,
          stake-locked: required-collateral,
          interest-rate: INTEREST-RATE-BPS,
          borrow-block: block-height,
          maturity-block: (+ block-height BLOCKS-PER-YEAR),
          status: STATUS-ACTIVE
        }
      )

      ;; Append loan ID to user's list
      (map-set user-loans tx-sender
        (unwrap! (as-max-len? (append current-user-loans loan-id) u10)
                 ERR-MAX-LOANS-REACHED)
      )

      ;; Transfer borrowed STX from contract to the actual caller
      (try! (as-contract (stx-transfer? amount tx-sender caller)))

      ;; Bump counters
      (var-set next-loan-id (+ loan-id u1))
      (var-set total-loans-issued (+ (var-get total-loans-issued) u1))
      (var-set total-active-loans (+ (var-get total-active-loans) u1))

      (ok loan-id)
    )
  )
)

;; Repay an active loan (principal + interest)
(define-public (repay-loan (loan-id uint) (amount uint))
  (begin
    (asserts! (is-active) ERR-CONTRACT-PAUSED)
    (asserts! (> amount u0) ERR-INVALID-AMOUNT)

    (let
      (
        (loan (unwrap! (map-get? loan-data loan-id) ERR-LOAN-NOT-FOUND))
        (borrower (get borrower loan))
        (remaining (get remaining-balance loan))
        (locked (get stake-locked loan))
        (elapsed (- block-height (get borrow-block loan)))
        (accrued-interest (calculate-interest
                            (get principal-amount loan)
                            (get interest-rate loan)
                            elapsed))
        (total-owed (+ remaining accrued-interest))
      )
      ;; Only the original borrower can repay
      (asserts! (is-eq tx-sender borrower) ERR-NOT-AUTHORIZED)
      (asserts! (is-eq (get status loan) STATUS-ACTIVE) ERR-LOAN-NOT-ACTIVE)
      (asserts! (<= amount total-owed) ERR-OVERPAYMENT)

      ;; Transfer repayment from borrower to contract
      (try! (stx-transfer? amount tx-sender (as-contract tx-sender)))

      ;; Determine how much principal is covered after interest
      (let
        (
          (interest-portion (if (>= amount accrued-interest)
                              accrued-interest
                              amount))
          (principal-portion (- amount interest-portion))
          (new-balance (- remaining principal-portion))
          ;; Unlock proportional collateral
          (collateral-to-unlock (if (is-eq new-balance u0)
                                  locked
                                  (/ (* principal-portion locked) remaining)))
          (new-locked (- locked collateral-to-unlock))
          (new-status (if (is-eq new-balance u0) STATUS-REPAID STATUS-ACTIVE))
          (current-stake (default-to { total-stake: u0, available-stake: u0 }
                           (map-get? user-stake tx-sender)))
        )
        ;; Update loan record
        (map-set loan-data loan-id
          (merge loan {
            remaining-balance: new-balance,
            stake-locked: new-locked,
            status: new-status
          })
        )

        ;; Unlock collateral back to available
        (map-set user-stake tx-sender
          {
            total-stake: (get total-stake current-stake),
            available-stake: (+ (get available-stake current-stake)
                               collateral-to-unlock)
          }
        )

        ;; If fully repaid, decrement active loan count
        (if (is-eq new-balance u0)
          (var-set total-active-loans
            (- (var-get total-active-loans) u1))
          true
        )

        (ok { paid: amount, remaining: new-balance, interest: interest-portion })
      )
    )
  )
)

;; Withdraw available (unlocked) collateral
(define-public (withdraw-stake (amount uint))
  (begin
    (asserts! (is-active) ERR-CONTRACT-PAUSED)
    (asserts! (> amount u0) ERR-INVALID-AMOUNT)

    (let
      (
        (caller tx-sender)
        (current-stake (default-to { total-stake: u0, available-stake: u0 }
                         (map-get? user-stake tx-sender)))
        (available (get available-stake current-stake))
      )
      (asserts! (>= available amount) ERR-INSUFFICIENT-BALANCE)

      ;; Transfer STX from contract back to the actual caller
      (try! (as-contract (stx-transfer? amount tx-sender caller)))

      ;; Reduce stake balances
      (map-set user-stake tx-sender
        {
          total-stake: (- (get total-stake current-stake) amount),
          available-stake: (- available amount)
        }
      )

      ;; Reduce protocol total
      (var-set total-staked (- (var-get total-staked) amount))

      (ok amount)
    )
  )
)

;; Admin: liquidate an overdue loan past its maturity block
(define-public (liquidate-loan (loan-id uint))
  (begin
    (asserts! (is-owner) ERR-NOT-AUTHORIZED)

    (let
      (
        (loan (unwrap! (map-get? loan-data loan-id) ERR-LOAN-NOT-FOUND))
        (borrower (get borrower loan))
        (locked (get stake-locked loan))
        (current-stake (default-to { total-stake: u0, available-stake: u0 }
                         (map-get? user-stake borrower)))
      )
      (asserts! (is-eq (get status loan) STATUS-ACTIVE) ERR-LOAN-NOT-ACTIVE)
      (asserts! (> block-height (get maturity-block loan)) ERR-LOAN-NOT-OVERDUE)

      ;; Mark loan as liquidated
      (map-set loan-data loan-id
        (merge loan { status: STATUS-LIQUIDATED, remaining-balance: u0, stake-locked: u0 })
      )

      ;; Seize collateral from the borrower's total stake
      (map-set user-stake borrower
        {
          total-stake: (- (get total-stake current-stake) locked),
          available-stake: (get available-stake current-stake)
        }
      )

      ;; Transfer seized collateral to contract owner
      (try! (as-contract (stx-transfer? locked tx-sender CONTRACT-OWNER)))

      ;; Update protocol counters
      (var-set total-active-loans (- (var-get total-active-loans) u1))
      (var-set total-staked (- (var-get total-staked) locked))

      (ok { liquidated: loan-id, collateral-seized: locked })
    )
  )
)

;; Admin: emergency pause / unpause
(define-public (pause-contract (paused bool))
  (begin
    (asserts! (is-owner) ERR-NOT-AUTHORIZED)
    (var-set is-paused paused)
    (ok paused)
  )
)

;; ---------------------------------------------------------------------------
;; Read-only functions
;; ---------------------------------------------------------------------------

(define-read-only (get-user-stake (user principal))
  (default-to { total-stake: u0, available-stake: u0 }
    (map-get? user-stake user))
)

(define-read-only (get-loan-info (loan-id uint))
  (map-get? loan-data loan-id)
)

(define-read-only (get-user-loans (user principal))
  (default-to (list) (map-get? user-loans user))
)

(define-read-only (get-loan-interest (loan-id uint))
  (match (map-get? loan-data loan-id)
    loan
      (let
        (
          (elapsed (- block-height (get borrow-block loan)))
        )
        (ok (calculate-interest
              (get principal-amount loan)
              (get interest-rate loan)
              elapsed))
      )
    (err u1005)
  )
)

(define-read-only (get-protocol-stats)
  {
    total-staked: (var-get total-staked),
    total-loans-issued: (var-get total-loans-issued),
    total-active-loans: (var-get total-active-loans),
    next-loan-id: (var-get next-loan-id),
    is-paused: (var-get is-paused)
  }
)

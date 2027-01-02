/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { provideNativeDateAdapter } from '@angular/material/core';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { faCheckCircle, faExclamationCircle, faExclamationTriangle } from '@fortawesome/free-solid-svg-icons';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { of, Subject, throwError } from 'rxjs';
import { HttpErrorResponse, HttpHeaders, HttpResponse } from '@angular/common/http';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';

import { Dates } from 'app/core/utils/dates';
import { SettingsService } from 'app/settings/settings.service';
import { SavingsService } from 'app/savings/savings.service';
import { ReportsService } from 'app/reports/reports.service';
import { PendingApprovalService } from 'app/core/maker-checker/pending-approval.service';
import { environment } from '../../../../environments/environment';
import { SavingsAccountTransactionsComponent } from './savings-account-transactions.component';

describe('SavingsAccountTransactionsComponent', () => {
  let component: SavingsAccountTransactionsComponent;
  let fixture: ComponentFixture<SavingsAccountTransactionsComponent>;

  const businessDate = new Date(2026, 0, 15);

  const setup = async (
    actionName: 'Deposit' | 'Withdrawal' | 'Force Withdrawal' = 'Deposit',
    decimalPlaces = 6,
    actionData: Record<string, unknown> = {},
    settingsOverrides: Record<string, unknown> = {}
  ) => {
    await TestBed.configureTestingModule({
      imports: [
        SavingsAccountTransactionsComponent,
        TranslateModule.forRoot()
      ],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            data: of({
              savingsAccountActionData: {
                currency: {
                  code: 'USD',
                  name: 'US Dollar',
                  displaySymbol: '$',
                  decimalPlaces
                },
                paymentTypeOptions: [
                  {
                    id: 1,
                    name: 'Cash'
                  }
                ],
                ...actionData
              }
            }),
            snapshot: {
              params: {
                name: actionName,
                savingAccountId: '42'
              }
            }
          }
        },
        {
          provide: SettingsService,
          useValue: {
            businessDate,
            dateFormat: 'dd MMMM yyyy',
            language: { code: 'en' },
            ...settingsOverrides
          }
        },
        {
          provide: SavingsService,
          useValue: {
            executeSavingsAccountTransactionsCommand: jest.fn(() => of({ resourceId: 1 })),
            forceWithdrawal: jest.fn(() => of({ resourceId: 1 }))
          }
        },
        {
          provide: ReportsService,
          useValue: {
            getPentahoRunReportData: jest.fn(() => of(new HttpResponse<ArrayBuffer>()))
          }
        },
        {
          provide: Dates,
          useValue: {
            formatDate: jest.fn(() => '15 January 2026')
          }
        },
        provideNativeDateAdapter(),
        provideAnimationsAsync()
      ]
    }).compileComponents();
    TestBed.inject(FaIconLibrary).addIcons(faCheckCircle, faExclamationCircle, faExclamationTriangle);

    fixture = TestBed.createComponent(SavingsAccountTransactionsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  };

  const setAmount = (amount: number | string | null) => {
    component.savingAccountTransactionForm.patchValue({
      transactionDate: businessDate,
      transactionAmount: amount,
      paymentTypeId: 1
    });
    component.savingAccountTransactionForm.controls.transactionAmount.updateValueAndValidity();
  };

  it.each([
    'Deposit',
    'Withdrawal'
  ] as const)('uses the same positive amount validation for %s', async (actionName) => {
    await setup(actionName);

    setAmount(0);

    expect(component.transactionCommand).toBe(actionName.toLowerCase());
    expect(component.savingAccountTransactionForm.controls.transactionAmount.hasError('min')).toBe(true);
    expect(component.savingAccountTransactionForm.valid).toBe(false);
  });

  it('is invalid when transaction amount is zero', async () => {
    await setup();

    setAmount(0);

    expect(component.savingAccountTransactionForm.controls.transactionAmount.hasError('min')).toBe(true);
    expect(component.savingAccountTransactionForm.valid).toBe(false);
  });

  it('is invalid when transaction amount is zero after decimal input processing', async () => {
    await setup();

    setAmount('0.00');

    expect(component.savingAccountTransactionForm.controls.transactionAmount.hasError('min')).toBe(true);
    expect(component.savingAccountTransactionForm.valid).toBe(false);
  });

  it('is invalid when transaction amount is negative', async () => {
    await setup();

    setAmount(-1);

    expect(component.savingAccountTransactionForm.controls.transactionAmount.hasError('min')).toBe(true);
    expect(component.savingAccountTransactionForm.valid).toBe(false);
  });

  it('is invalid when transaction amount is empty', async () => {
    await setup();

    setAmount('');

    expect(component.savingAccountTransactionForm.controls.transactionAmount.hasError('required')).toBe(true);
    expect(component.savingAccountTransactionForm.valid).toBe(false);
  });

  it('accepts the smallest supported positive amount', async () => {
    await setup();

    setAmount(component.minimumTransactionAmount);

    expect(component.savingAccountTransactionForm.controls.transactionAmount.valid).toBe(true);
    expect(component.savingAccountTransactionForm.valid).toBe(true);
  });

  it('uses account currency precision when selecting the minimum positive amount', async () => {
    await setup('Deposit', 3);

    expect(component.minimumTransactionAmount).toBe(0.001);

    setAmount(0.000001);
    expect(component.savingAccountTransactionForm.controls.transactionAmount.hasError('min')).toBe(true);

    setAmount(0.001);
    expect(component.savingAccountTransactionForm.valid).toBe(true);
  });

  it('does not proceed to confirmation when the amount is invalid', async () => {
    await setup();
    const next = jest.spyOn(component.stepper, 'next');

    setAmount(0);
    component.proceedToConfirmation();

    expect(next).not.toHaveBeenCalled();
  });

  it('keeps the existing amount format validation', async () => {
    await setup();

    setAmount('1.1234567');

    expect(component.savingAccountTransactionForm.controls.transactionAmount.hasError('highAmountValue')).toBe(true);
    expect(component.savingAccountTransactionForm.valid).toBe(false);
  });
  it('retains a known backend restriction inline, clears pending state and does not advance or retry', async () => {
    await setup();
    setAmount(1);
    const execute = jest
      .spyOn(TestBed.inject(SavingsService), 'executeSavingsAccountTransactionsCommand')
      .mockReturnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 400,
              error: {
                errors: [{ userMessageGlobalisationCode: 'error.msg.savings.product.transaction.purpose.unsupported' }]
              }
            })
        )
      );
    const next = jest.spyOn(component.stepper, 'next');
    component.confirmTransaction();
    fixture.detectChanges();
    expect(component.financialError).toBe('FinancialControls.Errors.purpose.unsupported');
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain(
      'FinancialControls.Errors.purpose.unsupported'
    );
    expect(component.isSubmitting).toBe(false);
    expect(execute).toHaveBeenCalledTimes(1);
    expect(next).not.toHaveBeenCalled();
    expect(component.transactionResponse).toBeNull();
  });
  it('preserves successful native submission and guards overlapping clicks', async () => {
    await setup();
    setAmount(1);
    const pending = new Subject<{ resourceId: number }>();
    const execute = jest
      .spyOn(TestBed.inject(SavingsService), 'executeSavingsAccountTransactionsCommand')
      .mockReturnValue(pending);
    const next = jest.spyOn(component.stepper, 'next');
    component.confirmTransaction();
    component.confirmTransaction();
    expect(execute).toHaveBeenCalledTimes(1);
    pending.next({ resourceId: 123 });
    pending.complete();
    expect(component.transactionResponse).toEqual({ resourceId: 123 });
    expect(next).toHaveBeenCalledTimes(1);
    expect(component.isSubmitting).toBe(false);
  });
  it('does not show a receipt when maker-checker holds the transaction for approval', async () => {
    await setup();
    setAmount(1);
    const held = { commandId: 5, resourceId: null as number | null, rollbackTransaction: true };
    const execute = jest
      .spyOn(TestBed.inject(SavingsService), 'executeSavingsAccountTransactionsCommand')
      .mockReturnValue(of(held));
    const handle = jest.spyOn(TestBed.inject(PendingApprovalService), 'handle');
    const navigate = jest.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const next = jest.spyOn(component.stepper, 'next');
    component.confirmTransaction();
    const target = [
      ['../../transactions'],
      { relativeTo: TestBed.inject(ActivatedRoute) }
    ];
    expect(handle).toHaveBeenCalledWith(held, ...target);
    expect(handle).toHaveReturnedWith(true);
    expect(next).not.toHaveBeenCalled();
    expect(component.transactionResponse).toBeNull();
    // Submit stays disabled while the app leaves the page, so the command is not sent twice
    expect(component.isSubmitting).toBe(true);
    component.confirmTransaction();
    expect(execute).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith(...target);
  });
  it('does not turn unknown backend errors into an invented restriction or receipt', async () => {
    await setup();
    setAmount(1);
    jest
      .spyOn(TestBed.inject(SavingsService), 'executeSavingsAccountTransactionsCommand')
      .mockReturnValue(throwError(() => new HttpErrorResponse({ status: 403, error: {} })));
    const next = jest.spyOn(component.stepper, 'next');
    component.confirmTransaction();
    expect(component.financialError).toBeNull();
    expect(next).not.toHaveBeenCalled();
    expect(component.isSubmitting).toBe(false);
  });

  it('does not send a finished transaction again from the confirmation step', async () => {
    await setup('Withdrawal');
    setAmount(1);
    component.confirmTransaction();
    component.confirmTransaction();
    expect(TestBed.inject(SavingsService).executeSavingsAccountTransactionsCommand).toHaveBeenCalledTimes(1);
  });

  it('keeps the date of the form for the receipt after sending it as text', async () => {
    await setup('Withdrawal');
    setAmount(1);
    component.confirmTransaction();
    expect(TestBed.inject(SavingsService).executeSavingsAccountTransactionsCommand).toHaveBeenCalledWith(
      '42',
      'withdrawal',
      expect.objectContaining({ transactionDate: '15 January 2026' })
    );
    expect(component.savingAccountTransactionForm.value.transactionDate).toEqual(businessDate);
  });

  it('keeps what was sent on the receipt when the form is changed afterwards', async () => {
    await setup('Withdrawal', 2);
    setAmount(200);
    component.savingAccountTransactionForm.patchValue({ note: 'School fees' });
    component.confirmTransaction();
    component.savingAccountTransactionForm.patchValue({ transactionAmount: 190, note: 'Other', paymentTypeId: null });
    component['cdr'].markForCheck();
    fixture.detectChanges();

    const receipt = fixture.nativeElement.querySelector('.transaction-details').textContent;
    expect(receipt).toContain('200.00');
    expect(receipt).toContain('School fees');
    expect(receipt).not.toContain('190.00');
    expect(receipt).toContain(component.paymentTypeOptions[0].name);
  });

  it('shows the confirmation and the receipt with the decimals of the currency', async () => {
    await setup('Withdrawal', 3);
    setAmount(0.001);
    component.confirmTransaction();
    component['cdr'].markForCheck();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.confirmation-details').textContent).toContain('0.001');
    expect(fixture.nativeElement.querySelector('.transaction-details').textContent).toContain('0.001');
  });

  describe('Force Withdrawal', () => {
    const setupForced = async (account: Record<string, unknown> = {}) => {
      await setup('Force Withdrawal', 2, {
        forceWithdrawal: {
          account: {
            summary: { accountBalance: 150, availableBalance: 150 },
            currency: { code: 'USD', decimalPlaces: 2 },
            ...account
          },
          setting: { enabled: true, limit: 100 }
        }
      });
      return jest.mocked(TestBed.inject(SavingsService).forceWithdrawal);
    };
    const show = (amount: number) => {
      setAmount(amount);
      component['cdr'].markForCheck();
      fixture.detectChanges();
      return fixture.nativeElement.querySelector('mifosx-force-withdrawal-summary').textContent as string;
    };

    it('shows the balance, the limit and the balance after the withdrawal, and warns below zero', async () => {
      await setupForced();

      expect(show(100)).not.toContain('Forced withdrawal below zero');
      const text = show(200);
      expect(text).toContain('$150.00');
      expect(text).toContain('$100.00');
      expect(text).toContain('$250.00');
      expect(text).toContain('-$50.00');
      expect(text).toContain('Forced withdrawal below zero');
      expect(component.savingAccountTransactionForm.valid).toBe(true);
    });

    it('stops an amount past the limit with a message', async () => {
      await setupForced();

      expect(show(250)).not.toContain('Forced withdrawal past the limit');
      expect(show(250.01)).toContain('Forced withdrawal past the limit');
      const next = jest.spyOn(component.stepper, 'next');
      component.proceedToConfirmation();
      expect(next).not.toHaveBeenCalled();
    });

    it('explains an amount on hold and a withdrawal fee', async () => {
      await setupForced({
        summary: { accountBalance: 150, availableBalance: 100 },
        savingsAmountOnHold: 50,
        charges: [{ isActive: true, chargeTimeType: { code: 'chargeTimeType.withdrawalFee' } }]
      });

      const text = show(101);
      expect(text).toContain('Forced withdrawal with amount on hold');
      expect(text).toContain('Forced withdrawal fee on top');
      expect(text).toContain('Forced withdrawal past the limit');
    });

    it('sends one forced withdrawal for overlapping clicks and shows the receipt', async () => {
      const send = await setupForced();
      const pending = new Subject<{ resourceId: number }>();
      send.mockReturnValue(pending);
      setAmount(200);
      component.confirmTransaction();
      component.confirmTransaction();
      pending.next({ resourceId: 9 });
      component.confirmTransaction();

      expect(send).toHaveBeenCalledTimes(1);
      expect(send).toHaveBeenCalledWith(
        '42',
        expect.objectContaining({ transactionAmount: 200, paymentTypeId: 1, transactionDate: '15 January 2026' }),
        expect.any(String)
      );
      expect(TestBed.inject(SavingsService).executeSavingsAccountTransactionsCommand).not.toHaveBeenCalled();
      expect(component.transactionResponse).toEqual({ resourceId: 9 });
    });

    it('repeats the same key when the answer was lost, and takes a new one for a changed amount', async () => {
      const send = await setupForced();
      send.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
      setAmount(200);
      component.confirmTransaction();
      component.confirmTransaction();
      setAmount(190);
      component.confirmTransaction();

      const keys = send.mock.calls.map((call) => call[2]);
      expect(keys[1]).toBe(keys[0]);
      expect(keys[2]).not.toBe(keys[0]);
    });

    it('keeps the refusal of the server on the page and takes a new key for the next try', async () => {
      const send = await setupForced();
      const code = 'error.msg.savingsaccount.transaction.insufficient.account.balance';
      send.mockReturnValue(
        throwError(
          () => new HttpErrorResponse({ status: 403, error: { errors: [{ userMessageGlobalisationCode: code }] } })
        )
      );
      setAmount(200);
      component.confirmTransaction();
      fixture.detectChanges();

      const alerts = fixture.nativeElement.querySelectorAll('[role="alert"]');
      expect(alerts).toHaveLength(1);
      expect(alerts[0].closest('.confirmation-container')).not.toBeNull();
      expect(alerts[0].textContent).toContain('Forced withdrawal refused');
      expect(component.transactionResponse).toBeNull();
      component.confirmTransaction();
      expect(send.mock.calls[1][2]).not.toBe(send.mock.calls[0][2]);

      component.proceedToConfirmation();
      expect(component.refusalMessage).toBeNull();
    });

    it.each([
      [
        'the message of the server',
        400,
        { errors: [{ userMessageGlobalisationCode: 'some.code', defaultUserMessage: 'Date is before activation.' }] },
        'Date is before activation.'
      ],
      [
        'the translation of its code',
        403,
        { errors: [{ userMessageGlobalisationCode: 'known.code', defaultUserMessage: 'Raw', args: [{ value: 7 }] }] },
        'Known reason 7'
      ],
      [
        'the message of the envelope',
        404,
        { defaultUserMessage: 'Account not found.', errors: [] },
        'Account not found.'
      ],
      [
        'a general text without any reason',
        403,
        null,
        'labels.text.Forced withdrawal refused without reason'
      ]
    ])('shows %s next to Submit', async (_case, status, body, expected) => {
      const send = await setupForced();
      const translate = TestBed.inject(TranslateService);
      translate.setTranslation('en', { errors: { 'known.code': 'Known reason {{params[0].value}}' } });
      translate.use('en');
      send.mockReturnValue(throwError(() => new HttpErrorResponse({ status, error: body })));
      setAmount(200);
      component.confirmTransaction();
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('.confirmation-container .refusal').textContent).toBe(expected);
      expect(fixture.nativeElement.querySelector('.unconfirmed')).toBeNull();
    });

    it.each([
      0,
      500
    ])('warns that the money may be withdrawn after status %s, until the same request is answered', async (status) => {
      const send = await setupForced();
      const warnings = () => {
        fixture.detectChanges();
        return fixture.nativeElement.querySelectorAll('.unconfirmed').length;
      };
      const failWith = (code: number, error: unknown = {}) =>
        send.mockReturnValue(throwError(() => new HttpErrorResponse({ status: code, error })));
      failWith(status);
      setAmount(200);
      component.confirmTransaction();
      // Next to Submit and in the form, where the request can be changed.
      expect(warnings()).toBe(2);

      setAmount(190);
      component.proceedToConfirmation();
      failWith(403, { errors: [{ userMessageGlobalisationCode: 'error.msg.date.not.allowed' }] });
      component.confirmTransaction();
      expect(warnings()).toBe(2);

      setAmount(200);
      component.confirmTransaction();
      expect(warnings()).toBe(0);
      const keys = send.mock.calls.map((call) => call[2]);
      expect(keys[1]).not.toBe(keys[0]);
      expect(keys[2]).toBe(keys[0]);
    });

    it.each([
      [
        401,
        null
      ],
      [
        403,
        { userMessageGlobalisationCode: 'error.msg.not.authorized', errors: [] }
      ],
      [
        403,
        { errors: [{ userMessageGlobalisationCode: 'error.msg.not.authorized' }] }
      ],
      [
        404,
        null
      ]
    ])('keeps the key of an unconfirmed withdrawal when its retry fails with %s %j', async (status, error) => {
      const send = await setupForced();
      send.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 0 })));
      send.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status, error })));
      setAmount(200);
      component.confirmTransaction();
      component.confirmTransaction();
      expect(component.hasUnconfirmedWithdrawal).toBe(true);
      expect(component.refusalMessage).toBeTruthy();

      component.confirmTransaction();

      const keys = send.mock.calls.map((call) => call[2]);
      expect(keys).toEqual([
        keys[0],
        keys[0],
        keys[0]
      ]);
      expect(component.hasUnconfirmedWithdrawal).toBe(false);
      expect(component.transactionResponse).toEqual({ resourceId: 1 });
    });

    it('shows and checks amounts with the decimals of the currency', async () => {
      await setupForced({
        summary: { accountBalance: 1.236, availableBalance: 1.236 },
        currency: { code: 'KWD', decimalPlaces: 3 }
      });

      const text = show(1.237);
      expect(text).toContain('1.236');
      expect(text).toContain('-KWD0.001');
    });

    it('shows no receipt while a second user has to approve it', async () => {
      const send = await setupForced();
      send.mockReturnValue(of({ commandId: 5, rollbackTransaction: true }));
      const notify = jest.spyOn(TestBed.inject(PendingApprovalService), 'notify');
      const navigate = jest.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      setAmount(200);
      component.confirmTransaction();
      component.confirmTransaction();

      expect(notify).toHaveBeenCalledTimes(1);
      expect(navigate).toHaveBeenCalledWith(['../../transactions'], expect.any(Object));
      expect(component.transactionResponse).toBeNull();
      expect(send).toHaveBeenCalledTimes(1);
    });
  });

  describe('printReceipt', () => {
    const originalCreateObjectURL = URL.createObjectURL;
    const originalRevokeObjectURL = URL.revokeObjectURL;
    let printSpy: jest.SpiedFunction<typeof window.print>;
    let openSpy: jest.SpiedFunction<typeof window.open>;
    let createUrlSpy: jest.Mock;
    let revokeUrlSpy: jest.Mock;

    const pdfResponse = (content = '%PDF-1.4\n', contentType = 'application/pdf', status = 200) => {
      const bytes = new Uint8Array(content.length);
      for (let i = 0; i < content.length; i++) {
        bytes[i] = content.charCodeAt(i);
      }
      return new HttpResponse<ArrayBuffer>({
        status,
        headers: new HttpHeaders({ 'Content-Type': contentType }),
        body: bytes.buffer
      });
    };

    beforeEach(() => {
      printSpy = jest.spyOn(window, 'print').mockImplementation(() => undefined);
      openSpy = jest.spyOn(window, 'open').mockImplementation(() => ({ opener: window }) as unknown as Window);
      createUrlSpy = jest.fn(() => 'blob:receipt-1');
      revokeUrlSpy = jest.fn();
      URL.createObjectURL = createUrlSpy as unknown as typeof URL.createObjectURL;
      URL.revokeObjectURL = revokeUrlSpy as unknown as typeof URL.revokeObjectURL;
    });

    afterEach(() => {
      fixture?.destroy();
      printSpy.mockRestore();
      openSpy.mockRestore();
      URL.createObjectURL = originalCreateObjectURL;
      URL.revokeObjectURL = originalRevokeObjectURL;
    });

    it('requests SavingsDepositReceipt with the transaction id and opens the PDF for a deposit', async () => {
      await setup(
        'Deposit',
        2,
        {},
        { tenantIdentifier: 'tenant-a', language: { code: 'fr' }, dateFormat: 'yyyy-MM-dd' }
      );
      const reports = TestBed.inject(ReportsService);
      const getReport = jest.spyOn(reports, 'getPentahoRunReportData').mockReturnValue(of(pdfResponse()));
      const openedWindow = { opener: window } as unknown as Window;
      openSpy.mockReturnValue(openedWindow);
      component.transactionResponse = { resourceId: 123 };

      component.printReceipt();

      expect(getReport).toHaveBeenCalledWith(
        'SavingsDepositReceipt',
        { 'output-type': 'PDF', R_transactionId: '123' },
        'tenant-a',
        'fr',
        'yyyy-MM-dd'
      );
      expect(createUrlSpy).toHaveBeenCalledTimes(1);
      expect(openSpy).toHaveBeenCalledWith('blob:receipt-1', '_blank');
      expect(openedWindow.opener).toBeNull();
      expect(printSpy).not.toHaveBeenCalled();
    });

    it('uses default tenant, locale, date format, and handles transaction id 0', async () => {
      await setup('Deposit', 2, {}, { tenantIdentifier: undefined, language: undefined, dateFormat: undefined });
      const getReport = jest
        .spyOn(TestBed.inject(ReportsService), 'getPentahoRunReportData')
        .mockReturnValue(of(pdfResponse('%PDF-2.0\n', 'APPLICATION/PDF; charset=binary')));
      component.transactionResponse = { resourceId: 0 };

      component.printReceipt();

      expect(getReport).toHaveBeenCalledWith(
        'SavingsDepositReceipt',
        { 'output-type': 'PDF', R_transactionId: '0' },
        environment.fineractPlatformTenantId,
        'en',
        'dd MMMM yyyy'
      );
      expect(openSpy).toHaveBeenCalledWith('blob:receipt-1', '_blank');
      expect(printSpy).not.toHaveBeenCalled();
    });

    it('ignores overlapping print clicks while the report request is pending', async () => {
      await setup('Deposit');
      const pending = new Subject<HttpResponse<ArrayBuffer>>();
      const getReport = jest.spyOn(TestBed.inject(ReportsService), 'getPentahoRunReportData').mockReturnValue(pending);
      component.transactionResponse = { resourceId: 45 };

      component.printReceipt();
      component.printReceipt();

      expect(getReport).toHaveBeenCalledTimes(1);
      expect(component.isPrintingReceipt).toBe(true);
      pending.next(pdfResponse());
      pending.complete();
      expect(component.isPrintingReceipt).toBe(false);
    });

    it('downloads the PDF and revokes the popup URL when the browser blocks the popup', async () => {
      await setup('Deposit');
      jest.spyOn(TestBed.inject(ReportsService), 'getPentahoRunReportData').mockReturnValue(of(pdfResponse()));
      openSpy.mockReturnValue(null);
      const clickSpy = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
      createUrlSpy.mockReturnValueOnce('blob:popup').mockReturnValueOnce('blob:download');
      component.transactionResponse = { resourceId: 88 };

      component.printReceipt();

      expect(openSpy).toHaveBeenCalledWith('blob:popup', '_blank');
      expect(revokeUrlSpy).toHaveBeenCalledWith('blob:popup');
      expect(clickSpy).toHaveBeenCalledTimes(1);
      expect(printSpy).not.toHaveBeenCalled();
      clickSpy.mockRestore();
    });

    it('revokes the previous receipt blob URL when printing again and on destroy', async () => {
      await setup('Deposit');
      jest.spyOn(TestBed.inject(ReportsService), 'getPentahoRunReportData').mockReturnValue(of(pdfResponse()));
      createUrlSpy.mockReturnValueOnce('blob:first').mockReturnValueOnce('blob:second');
      component.transactionResponse = { resourceId: 12 };

      component.printReceipt();
      component.printReceipt();
      expect(revokeUrlSpy).toHaveBeenCalledWith('blob:first');

      fixture.destroy();
      expect(revokeUrlSpy).toHaveBeenCalledWith('blob:second');
    });

    it.each([
      [
        'non-PDF content type',
        pdfResponse('%PDF-1.4\n', 'text/html')
      ],
      [
        'invalid PDF header',
        pdfResponse('not a pdf document', 'application/pdf')
      ],
      [
        'empty body',
        pdfResponse('', 'application/pdf')
      ],
      [
        'non-ArrayBuffer body',
        new HttpResponse<any>({
          status: 200,
          headers: new HttpHeaders({ 'Content-Type': 'application/pdf' }),
          body: 'string-body'
        })
      ]
    ])('falls back to window.print for %s', async (_label, response) => {
      await setup('Deposit');
      jest.spyOn(TestBed.inject(ReportsService), 'getPentahoRunReportData').mockReturnValue(of(response));
      component.transactionResponse = { resourceId: 55 };

      component.printReceipt();

      expect(printSpy).toHaveBeenCalledTimes(1);
      expect(openSpy).not.toHaveBeenCalled();
      expect(component.isPrintingReceipt).toBe(false);
    });

    it('falls back to window.print when the report request fails', async () => {
      await setup('Deposit');
      jest
        .spyOn(TestBed.inject(ReportsService), 'getPentahoRunReportData')
        .mockReturnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
      component.transactionResponse = { resourceId: 55 };

      component.printReceipt();

      expect(printSpy).toHaveBeenCalledTimes(1);
      expect(openSpy).not.toHaveBeenCalled();
      expect(component.isPrintingReceipt).toBe(false);
    });

    it.each([
      [
        'null',
        null
      ],
      [
        'undefined',
        undefined
      ],
      [
        'empty string',
        ''
      ],
      [
        'whitespace',
        '   '
      ],
      [
        'NaN',
        NaN
      ],
      [
        'Infinity',
        Infinity
      ],
      [
        'object',
        {}
      ]
    ])('falls back to window.print when transaction resourceId is %s', async (_label, resourceId) => {
      await setup('Deposit');
      const getReport = jest.spyOn(TestBed.inject(ReportsService), 'getPentahoRunReportData');
      component.transactionResponse = { resourceId };

      component.printReceipt();

      expect(getReport).not.toHaveBeenCalled();
      expect(printSpy).toHaveBeenCalledTimes(1);
    });

    it('disables the print button while the receipt request is pending and ignores destroy errors', async () => {
      await setup('Deposit', 2);
      setAmount(50);
      component.confirmTransaction();
      fixture.detectChanges();
      const pending = new Subject<HttpResponse<ArrayBuffer>>();
      jest.spyOn(TestBed.inject(ReportsService), 'getPentahoRunReportData').mockReturnValue(pending);
      const printButton = Array.from(fixture.nativeElement.querySelectorAll('button')).find(
        (button) => (button as HTMLButtonElement).textContent?.trim() === 'labels.buttons.PRINT'
      ) as HTMLButtonElement;
      expect(printButton.disabled).toBe(false);

      printButton.click();
      fixture.detectChanges();
      expect(printButton.disabled).toBe(true);

      fixture.destroy();
      pending.error(new HttpErrorResponse({ status: 500 }));
      expect(printSpy).not.toHaveBeenCalled();
    });

    it.each([
      'Withdrawal',
      'Force Withdrawal'
    ] as const)('keeps window.print without calling the deposit report for %s', async (actionName) => {
      await setup(actionName);
      const getReport = jest.spyOn(TestBed.inject(ReportsService), 'getPentahoRunReportData');
      component.transactionResponse = { resourceId: 77 };

      component.printReceipt();

      expect(getReport).not.toHaveBeenCalled();
      expect(printSpy).toHaveBeenCalledTimes(1);
    });
  });
});

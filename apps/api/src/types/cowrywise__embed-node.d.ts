declare module '@cowrywise/embed-node' {
  export interface EmbedConfig {
    client_id: string;
    client_secret: string;
    embed_api_base_url: string;
  }

  export interface ApiResponse<T = any> {
    status: string;
    message: string;
    data: T;
  }

  export interface CreateAccountParams {
    first_name: string;
    last_name: string;
    email: string;
    phone_number: string;
    terms_of_use_accepted: boolean;
  }

  export interface UpdateIdentityParams {
    identity_type: 'bvn';
    identity_value: string;
  }

  export interface CreateWalletParams {
    account_id: string;
    currency_code: string;
  }

  export interface CreateInvestmentParams {
    account_id: string;
    asset_code: string;
    auto_reinvest?: boolean;
  }

  export interface TransferFromWalletParams {
    product_code: string;
    amount: string;
  }

  export interface PriceHistoryParams {
    asset_id: string;
    from_date: string;
    to_date: string;
  }

  export interface CreateSavingsParams {
    account_id: string;
    currency_code: string;
    days: string;
    interest_enabled: string;
  }

  export default class Client {
    constructor(config: EmbedConfig);
    accounts: {
      createAccount(params: CreateAccountParams): Promise<ApiResponse<any>>;
      updateIdentity(accountId: string, params: UpdateIdentityParams): Promise<ApiResponse<any>>;
    };
    wallets: {
      createWallet(params: CreateWalletParams): Promise<ApiResponse<any>>;
      getWallets(): Promise<ApiResponse<any>>;
      transferFromWallet(walletId: string, params: TransferFromWalletParams): Promise<ApiResponse<any>>;
    };
    assets: {
      getAssets(asset_type?: 'mutual_fund' | 'tbills' | string): Promise<ApiResponse<any>>;
      getIndexes(): Promise<ApiResponse<any>>;
      getIndexesAsset(index_id: string): Promise<ApiResponse<any>>;
    };
    prices: {
      getPriceHistory(params: PriceHistoryParams): Promise<ApiResponse<any>>;
    };
    investments: {
      createInvestment(params: CreateInvestmentParams): Promise<ApiResponse<{ product_code: string; [key: string]: any }>>;
      liquidateInvestment(investmentId: string, params: { units?: string; amount?: string }): Promise<ApiResponse<any>>;
      getInvestments(accountId?: string): Promise<ApiResponse<any>>;
    };
    withdrawals: {
      initiateWithdrawalIntent(params: { account_id: string; bank_id: string; amount: string; currency: 'NGN' }): Promise<ApiResponse<any>>;
      getWithdrawalIntents(accountId: string, currency: 'NGN'): Promise<ApiResponse<any>>;
      cancelWithdrawalIntent(params: { account_id: string; reference: string; currency: 'NGN' }): Promise<ApiResponse<any>>;
    };
    savings: {
      createSavings(params: CreateSavingsParams): Promise<ApiResponse<any>>;
    };
  }
}

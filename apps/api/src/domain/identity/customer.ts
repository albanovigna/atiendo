export type Channel = 'web' | 'whatsapp';

export type CustomerProps = {
  id: string;
  businessId: string;
  name: string;
  phone: string | null;
  email: string | null;
  channel: Channel;
  externalId: string | null;
  createdAt: Date;
};

export class Customer {
  private constructor(private readonly props: CustomerProps) {}

  static create(props: CustomerProps): Customer {
    const name = props.name.trim();
    if (name.length < 2) {
      throw new Error('Customer name is too short');
    }
    return new Customer({ ...props, name });
  }

  static rehydrate(props: CustomerProps): Customer {
    return new Customer(props);
  }

  get id(): string {
    return this.props.id;
  }

  get businessId(): string {
    return this.props.businessId;
  }

  get name(): string {
    return this.props.name;
  }

  get channel(): Channel {
    return this.props.channel;
  }

  toProps(): CustomerProps {
    return { ...this.props };
  }
}

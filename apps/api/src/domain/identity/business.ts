export type BusinessProps = {
  id: string;
  name: string;
  slug: string;
  description: string;
  city: string;
  address: string;
  timezone: string;
};

export class Business {
  private constructor(private readonly props: BusinessProps) {}

  static rehydrate(props: BusinessProps): Business {
    return new Business(props);
  }

  get id(): string {
    return this.props.id;
  }

  get name(): string {
    return this.props.name;
  }

  get slug(): string {
    return this.props.slug;
  }

  get description(): string {
    return this.props.description;
  }

  get city(): string {
    return this.props.city;
  }

  get address(): string {
    return this.props.address;
  }

  get timezone(): string {
    return this.props.timezone;
  }

  toProps(): BusinessProps {
    return { ...this.props };
  }
}
